import fs from 'fs';
import { Router, Request, Response } from 'express';
import { v4 as uuidv4 } from 'uuid';
import prisma from '../lib/prisma';
import { validateAndAnalyzeReport } from '../agent/reportAnalyzer';
import {
  authenticateUser,
  requireRole,
  isPatientOwner,
  isDoctorAuthorizedForPatient,
} from '../middleware/auth';
import {
  isValidReportFile,
  saveReportDataUrl,
  resolveReportStoragePath,
  deleteReportFile,
} from '../services/storageService';
import { logAuditEvent } from '../services/auditService';

const router = Router();

function serializeReport(r: any) {
  let recommendations: string[] = [];
  if (Array.isArray(r.recommendations)) {
    recommendations = r.recommendations;
  } else if (typeof r.recommendations === 'string' && r.recommendations.trim()) {
    try {
      const parsed = JSON.parse(r.recommendations);
      recommendations = Array.isArray(parsed) ? parsed : [r.recommendations];
    } catch {
      recommendations = r.recommendations.split('\n').map((s: string) => s.trim()).filter(Boolean);
    }
  }
  return {
    ...r,
    recommendations,
    doctorRespondedBy: r.reviewedBy ?? undefined,
    uploadTimestamp: r.uploadTimestamp instanceof Date ? r.uploadTimestamp.toISOString() : r.uploadTimestamp,
    sharedTimestamp: r.sharedTimestamp instanceof Date ? r.sharedTimestamp.toISOString() : r.sharedTimestamp,
    viewedAt: r.viewedAt instanceof Date ? r.viewedAt.toISOString() : r.viewedAt,
    reviewedAt: r.reviewedAt instanceof Date ? r.reviewedAt.toISOString() : r.reviewedAt,
    responseTimestamp: r.responseTimestamp instanceof Date ? r.responseTimestamp.toISOString() : r.responseTimestamp,
  };
}

async function resolvePatientCandidateIds(rawId: string): Promise<string[]> {
  const patient = await prisma.patients.findFirst({
    where: {
      OR: [
        { patientId: rawId },
        { legacyPatientId: rawId },
        { id: rawId },
      ],
    },
    select: { patientId: true, legacyPatientId: true, id: true },
  });
  return Array.from(new Set(
    [rawId, patient?.patientId, patient?.legacyPatientId, patient?.id].filter(Boolean) as string[]
  ));
}

// POST /api/reports/analyze
router.post('/analyze', authenticateUser, (req: Request, res: Response) => {
  try {
    const { fileName, fileType = 'application/pdf', fileDataUrl, sampleType } = req.body;
    if (!fileName || typeof fileName !== 'string') {
      return res.status(400).json({ error: 'File name is required' });
    }

    const fileCheck = isValidReportFile(fileType, fileDataUrl);
    if (!fileCheck.valid) {
      return res.status(400).json({ error: fileCheck.error });
    }

    const validationResult = validateAndAnalyzeReport(fileName, fileType, fileDataUrl, sampleType);
    if (!validationResult.isValid) {
      return res.json({
        success: false,
        isValid: false,
        rejectionReason: validationResult.rejectionReason,
        code: validationResult.code,
        confidenceScore: validationResult.confidenceScore,
      });
    }

    return res.json({
      success: true,
      isValid: true,
      summary: validationResult.summary,
      confidenceScore: validationResult.confidenceScore,
      analyzedAt: new Date().toISOString(),
    });
  } catch (error) {
    console.error('Report analysis error:', error);
    return res.status(500).json({ error: 'Failed to analyze report' });
  }
});

// POST /api/reports/share — Secure persistent upload + PostgreSQL metadata
router.post('/share', authenticateUser, async (req: Request, res: Response) => {
  try {
    const user = req.user!;

    let rawPatientId = user.patientId || user.id || 'NC-2026-00101';
    let patientName = user.name || 'Patient';
    if (user.role === 'admin' || user.role === 'doctor') {
      rawPatientId = req.body.patientId || rawPatientId;
      patientName = req.body.patientName || patientName;
    }

    const {
      doctorId,
      doctorName,
      doctorDepartment,
      fileName,
      fileType = 'application/pdf',
      fileSize = '500 KB',
      fileDataUrl,
      reportType = 'Medical Document',
      consentGiven = false,
      aiSummary,
      sampleType,
    } = req.body;

    if (!doctorId || !doctorName) {
      return res.status(400).json({ error: 'Doctor selection is required' });
    }
    if (!fileName || typeof fileName !== 'string') {
      return res.status(400).json({ error: 'Report file is required' });
    }
    if (!consentGiven) {
      return res.status(400).json({ error: 'Patient consent is required before sharing' });
    }

    const fileCheck = isValidReportFile(fileType, fileDataUrl);
    if (!fileCheck.valid) {
      return res.status(400).json({ error: fileCheck.error });
    }

    const validationResult = validateAndAnalyzeReport(fileName, fileType, fileDataUrl, sampleType);
    if (!validationResult.isValid) {
      return res.status(400).json({
        error: `Cannot share an invalid document: ${validationResult.rejectionReason}`,
      });
    }

    // Resolve canonical patient & doctor for FK integrity
    const patient = await prisma.patients.findFirst({
      where: {
        OR: [
          { patientId: rawPatientId },
          { legacyPatientId: rawPatientId },
          { id: rawPatientId },
        ],
      },
    });
    if (!patient) {
      return res.status(404).json({ error: 'Patient profile not found for this account.' });
    }

    const doctor = await prisma.doctors.findFirst({
      where: {
        OR: [
          { id: doctorId },
          { name: { equals: doctorName, mode: 'insensitive' } },
        ],
      },
    });
    if (!doctor) {
      return res.status(404).json({ error: 'Selected doctor was not found.' });
    }

    const reportId = `rep_${uuidv4().slice(0, 8)}`;
    const safeDataUrl = fileDataUrl || '';
    const isServerless = Boolean(process.env.VERCEL);
    const storagePath = !isServerless && safeDataUrl.startsWith('data:')
      ? saveReportDataUrl(reportId, fileName, fileType, safeDataUrl)
      : null;

    const summary = aiSummary || validationResult.summary;
    const now = new Date();

    const created = await prisma.medical_reports.create({
      data: {
        id: reportId,
        patientId: patient.patientId,
        patientName: patient.name || patientName,
        patientAge: req.body.patientAge || patient.age || 38,
        patientGender: req.body.patientGender || patient.gender || 'Male',
        doctorId: doctor.id,
        doctorName: doctor.name,
        doctorDepartment: doctorDepartment || doctor.department,
        fileName: fileName.slice(0, 255),
        fileType,
        fileSize: String(fileSize).slice(0, 50),
        fileDataUrl: storagePath ? `/api/reports/${reportId}/download` : (safeDataUrl || `/api/reports/${reportId}/download`),
        storagePath,
        reportType: summary?.documentType || reportType,
        reportDate: summary?.reportDate || 'Today',
        uploadTimestamp: now,
        sharedTimestamp: now,
        status: 'new',
        consentGiven: true,
        aiSummary: summary as any,
      },
    });

    await logAuditEvent({
      userId: user.id,
      userName: user.name,
      userRole: user.role,
      action: 'REPORT_UPLOADED_AND_SHARED',
      patientId: patient.patientId,
      details: `Uploaded & shared ${reportId} (${fileName}) with ${doctor.name}`,
    });

    return res.status(201).json({
      success: true,
      message: `Report successfully transmitted to ${doctor.name}`,
      report: serializeReport(created),
    });
  } catch (error) {
    console.error('Report sharing error:', error);
    return res.status(500).json({ error: 'Failed to share report' });
  }
});

// GET /api/reports/all
router.get('/all', authenticateUser, requireRole(['doctor', 'admin']), async (req: Request, res: Response) => {
  try {
    const user = req.user!;
    const all = await prisma.medical_reports.findMany({ orderBy: { uploadTimestamp: 'desc' } });

    if (user.role === 'admin') {
      const serialized = all.map(serializeReport);
      return res.json({ success: true, total: serialized.length, reports: serialized });
    }

    const scoped: any[] = [];
    for (const r of all) {
      if (
        r.doctorId === user.doctorId ||
        (user.name && r.doctorName?.toLowerCase() === user.name.toLowerCase()) ||
        (await isDoctorAuthorizedForPatient(user, r.patientId))
      ) {
        scoped.push(serializeReport(r));
      }
    }
    return res.json({ success: true, total: scoped.length, reports: scoped });
  } catch (error) {
    console.error('List all reports error:', error);
    return res.status(500).json({ error: 'Failed to retrieve reports' });
  }
});

// GET /api/reports/patient/:patientId
router.get('/patient/:patientId', authenticateUser, async (req: Request, res: Response) => {
  try {
    const { patientId } = req.params;
    const user = req.user!;

    if (user.role === 'patient') {
      if (!isPatientOwner(user, patientId)) {
        return res.status(403).json({ error: 'Access denied (IDOR Protection): You are only authorized to view your own medical reports.' });
      }
    } else if (user.role === 'doctor') {
      if (!(await isDoctorAuthorizedForPatient(user, patientId))) {
        return res.status(403).json({ error: 'Access denied: You are not authorized to view reports for this patient.' });
      }
    }

    const candidateIds = await resolvePatientCandidateIds(patientId);
    if (user.patientId && user.role === 'patient') {
      const userIds = await resolvePatientCandidateIds(user.patientId);
      userIds.forEach(id => {
        if (!candidateIds.includes(id)) candidateIds.push(id);
      });
    }

    const rows = await prisma.medical_reports.findMany({
      where: { patientId: { in: candidateIds } },
      orderBy: { uploadTimestamp: 'desc' },
    });

    const serialized = rows.map(serializeReport);
    return res.json({ success: true, patientId, total: serialized.length, reports: serialized });
  } catch (error) {
    console.error('Get patient reports error:', error);
    return res.status(500).json({ error: 'Failed to retrieve patient reports' });
  }
});

// GET /api/reports/doctor/:doctorId
router.get('/doctor/:doctorId', authenticateUser, requireRole(['doctor', 'admin']), async (req: Request, res: Response) => {
  try {
    const { doctorId } = req.params;
    const user = req.user!;

    if (user.role === 'doctor' && user.doctorId !== doctorId) {
      return res.status(403).json({ error: 'Access denied (BOLA Protection): Doctors can only view their own clinical reports inbox.' });
    }

    const rows = await prisma.medical_reports.findMany({
      where: {
        OR: [
          { doctorId },
          ...(user.role === 'doctor' && user.name
            ? [{ doctorName: { equals: user.name, mode: 'insensitive' as const } }]
            : []),
        ],
      },
      orderBy: { uploadTimestamp: 'desc' },
    });

    const serialized = rows.map(serializeReport);
    return res.json({ success: true, doctorId, total: serialized.length, reports: serialized });
  } catch (error) {
    console.error('Get doctor reports error:', error);
    return res.status(500).json({ error: 'Failed to retrieve doctor reports' });
  }
});

// GET /api/reports/:id/download — Secure authenticated file download
router.get('/:id/download', authenticateUser, async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const user = req.user!;
    const report = await prisma.medical_reports.findUnique({ where: { id } });

    if (!report) {
      return res.status(404).json({ error: 'Report not found' });
    }

    if (user.role === 'patient' && !isPatientOwner(user, report.patientId)) {
      return res.status(403).json({ error: 'Access denied: You cannot download another patient’s medical report.' });
    }
    if (user.role === 'doctor') {
      const assigned =
        report.doctorId === user.doctorId ||
        (user.name && report.doctorName?.toLowerCase() === user.name.toLowerCase()) ||
        (await isDoctorAuthorizedForPatient(user, report.patientId));
      if (!assigned) {
        return res.status(403).json({ error: 'Access denied: You are not authorized to download this report.' });
      }
    }

    await logAuditEvent({
      userId: user.id,
      userName: user.name,
      userRole: user.role,
      action: 'REPORT_DOWNLOADED',
      patientId: report.patientId,
      details: `Downloaded report ${report.id} (${report.fileName})`,
    });

    if (report.storagePath) {
      const filePath = resolveReportStoragePath(report.storagePath);
      if (filePath) {
        res.setHeader('Content-Type', report.fileType || 'application/octet-stream');
        res.setHeader('Content-Disposition', `attachment; filename="${report.fileName.replace(/["\r\n]/g, '')}"`);
        return fs.createReadStream(filePath).pipe(res);
      }
    }

    if (report.fileDataUrl && report.fileDataUrl.startsWith('data:')) {
      const commaIdx = report.fileDataUrl.indexOf(',');
      if (commaIdx !== -1) {
        const buffer = Buffer.from(report.fileDataUrl.slice(commaIdx + 1), 'base64');
        res.setHeader('Content-Type', report.fileType || 'application/octet-stream');
        res.setHeader('Content-Disposition', `attachment; filename="${report.fileName.replace(/["\r\n]/g, '')}"`);
        return res.send(buffer);
      }
    }

    return res.status(404).json({ error: 'Stored report file not found.' });
  } catch (error) {
    console.error('Download report error:', error);
    return res.status(500).json({ error: 'Failed to download report' });
  }
});

// GET /api/reports/:id
router.get('/:id', authenticateUser, async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const user = req.user!;
    const report = await prisma.medical_reports.findFirst({
      where: {
        OR: [{ id }, { patientId: id }],
      },
    });

    if (!report) {
      return res.status(404).json({ error: 'Report not found' });
    }

    if (user.role === 'patient') {
      if (!isPatientOwner(user, report.patientId)) {
        return res.status(403).json({ error: 'Access denied (IDOR Protection): You cannot view medical reports belonging to another patient.' });
      }
    } else if (user.role === 'doctor') {
      const isAssignedDoctor =
        report.doctorId === user.doctorId ||
        (user.name && report.doctorName?.toLowerCase() === user.name.toLowerCase()) ||
        (await isDoctorAuthorizedForPatient(user, report.patientId));
      if (!isAssignedDoctor) {
        return res.status(403).json({ error: 'Access denied: You are not authorized to view this patient report.' });
      }
    }

    return res.json({ success: true, report: serializeReport(report) });
  } catch (error) {
    console.error('Get report error:', error);
    return res.status(500).json({ error: 'Failed to retrieve report' });
  }
});

// PATCH /api/reports/:id/view OR /api/reports/:id/reviewed
const handleMarkAsReviewed = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const user = req.user!;

    if (user.role !== 'doctor' && user.role !== 'admin') {
      return res.status(403).json({ error: 'Access denied: Only attending medical doctors or administrators can mark reports as reviewed.' });
    }

    const report = await prisma.medical_reports.findUnique({ where: { id } });
    if (!report) {
      return res.status(404).json({ error: 'Report not found' });
    }

    if (user.role === 'doctor' && report.doctorId !== user.doctorId) {
      return res.status(403).json({ error: 'Access denied (BOLA Protection): You can only review reports specifically assigned to you.' });
    }

    const now = new Date();
    const updated = await prisma.medical_reports.update({
      where: { id },
      data: {
        status: 'reviewed',
        viewedAt: now,
        reviewedAt: now,
        reviewedBy: user.name || report.doctorName || 'Attending Physician',
      },
    });

    await logAuditEvent({
      userId: user.id,
      userName: user.name,
      userRole: user.role,
      action: 'REPORT_REVIEWED',
      patientId: report.patientId,
      details: `Marked report ${id} as reviewed`,
    });

    return res.json({
      success: true,
      message: 'Report status updated to Reviewed',
      report: serializeReport(updated),
    });
  } catch (error) {
    console.error('Mark report reviewed error:', error);
    return res.status(500).json({ error: 'Failed to update report review status' });
  }
};

router.patch('/:id/view', authenticateUser, handleMarkAsReviewed);
router.patch('/:id/reviewed', authenticateUser, handleMarkAsReviewed);
router.post('/:id/view', authenticateUser, handleMarkAsReviewed);

// POST /api/reports/:id/respond
router.post('/:id/respond', authenticateUser, requireRole(['doctor', 'admin']), async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const { responseText, recommendations } = req.body;
    const user = req.user!;

    if (!responseText || typeof responseText !== 'string' || !responseText.trim()) {
      return res.status(400).json({ error: 'Clinical response text is required' });
    }

    const report = await prisma.medical_reports.findUnique({ where: { id } });
    if (!report) {
      return res.status(404).json({ error: 'Report not found' });
    }

    if (user.role === 'doctor' && report.doctorId !== user.doctorId) {
      return res.status(403).json({ error: 'Access denied (BOLA Protection): You can only provide clinical responses to reports specifically assigned to you.' });
    }

    const now = new Date();
    const serializedRecs = Array.isArray(recommendations)
      ? JSON.stringify(recommendations)
      : (typeof recommendations === 'string' && recommendations.trim() ? JSON.stringify([recommendations.trim()]) : report.recommendations);
    const updated = await prisma.medical_reports.update({
      where: { id },
      data: {
        doctorResponse: responseText.trim(),
        responseTimestamp: now,
        recommendations: serializedRecs,
        status: 'reviewed',
        viewedAt: now,
        reviewedAt: now,
        reviewedBy: user.name || report.doctorName,
      },
    });

    await logAuditEvent({
      userId: user.id,
      userName: user.name,
      userRole: user.role,
      action: 'REPORT_CLINICAL_RESPONSE',
      patientId: report.patientId,
      details: `Doctor transmitted clinical response for report ${id}`,
    });

    return res.json({
      success: true,
      message: `Clinical response transmitted to patient ${report.patientName}`,
      report: serializeReport(updated),
    });
  } catch (error) {
    console.error('Report respond error:', error);
    return res.status(500).json({ error: 'Failed to submit clinical response' });
  }
});

// DELETE /api/reports/:id
router.delete('/:id', authenticateUser, async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const user = req.user!;
    const report = await prisma.medical_reports.findUnique({ where: { id } });

    if (!report) {
      return res.status(404).json({ error: 'Report not found' });
    }

    if (user.role === 'patient' && !isPatientOwner(user, report.patientId)) {
      return res.status(403).json({ error: 'Access denied: You can only delete your own medical reports.' });
    }
    if (user.role === 'doctor') {
      return res.status(403).json({ error: 'Access denied: Doctors cannot delete patient medical records.' });
    }

    await prisma.medical_reports.delete({ where: { id } });
    deleteReportFile(report.storagePath);

    await logAuditEvent({
      userId: user.id,
      userName: user.name,
      userRole: user.role,
      action: 'REPORT_DELETED',
      patientId: report.patientId,
      details: `Removed medical report ${id} (${report.fileName})`,
    });

    return res.json({
      success: true,
      message: 'Report removed from patient records',
      report: serializeReport(report),
    });
  } catch (error) {
    console.error('Delete report error:', error);
    return res.status(500).json({ error: 'Failed to delete report' });
  }
});

export default router;
