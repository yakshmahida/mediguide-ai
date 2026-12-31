import { Router, Request, Response } from 'express';
import { v4 as uuidv4 } from 'uuid';
import prisma from '../lib/prisma';
import { authenticateUser, requireRole, isPatientOwner, isDoctorAuthorizedForPatient } from '../middleware/auth';
import { validateVitalsInput, calculateBMI, getBMICategory } from '../services/vitalsService';
import { logAuditEvent } from '../services/auditService';

const router = Router();

function calculateAge(dobStr: string): number {
  try {
    const dob = new Date(dobStr);
    if (isNaN(dob.getTime())) return 0;
    const diffMs = Date.now() - dob.getTime();
    const ageDt = new Date(diffMs);
    return Math.abs(ageDt.getUTCFullYear() - 1970);
  } catch {
    return 0;
  }
}

function serializeVitals(v: any) {
  return {
    ...v,
    recorded_at: v.recorded_at instanceof Date ? v.recorded_at.toISOString() : v.recorded_at,
  };
}

function serializePatient(p: any) {
  return {
    ...p,
    createdAt: p.createdAt instanceof Date ? p.createdAt.toISOString() : p.createdAt,
    updatedAt: p.updatedAt instanceof Date ? p.updatedAt.toISOString() : p.updatedAt,
  };
}

async function findPatientByAnyId(paramId: string) {
  return prisma.patients.findFirst({
    where: {
      OR: [
        { id: paramId },
        { patientId: paramId },
        { legacyPatientId: paramId },
      ],
    },
  });
}

async function generateUniquePatientId(): Promise<string> {
  const currentYear = new Date().getFullYear();
  const existing = await prisma.patients.findMany({
    select: { patientId: true },
  });
  let maxSeq = 100;
  for (const p of existing) {
    const match = p.patientId?.match(/NC-\d{4}-(\d+)/);
    if (match && match[1]) {
      const num = parseInt(match[1], 10);
      if (!isNaN(num) && num > maxSeq) maxSeq = num;
    }
  }
  return `NC-${currentYear}-${String(maxSeq + 1).padStart(5, '0')}`;
}

async function getPatientVitalsRecords(patient: { patientId: string; id: string; legacyPatientId?: string | null }) {
  const ids = Array.from(new Set([patient.patientId, patient.id, patient.legacyPatientId].filter(Boolean) as string[]));
  const rows = await prisma.vitals_records.findMany({
    where: {
      OR: [
        { patientId: { in: ids } },
        { legacyPatientId: { in: ids } },
      ],
    },
    orderBy: { recorded_at: 'desc' },
  });
  return rows.map(serializeVitals);
}

// 1. GET /api/patients
router.get('/', authenticateUser, requireRole(['admin', 'doctor']), async (req: Request, res: Response) => {
  try {
    const user = req.user!;
    const { q, department } = req.query;

    let results = await prisma.patients.findMany({
      where: {
        patientId: { not: 'SYSTEM' },
        ...(department && typeof department === 'string' && department !== 'all'
          ? { department: { equals: department, mode: 'insensitive' } }
          : {}),
      },
      include: {
        vitals_records: {
          orderBy: { recorded_at: 'desc' },
          take: 1,
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    if (user.role === 'doctor') {
      const allowed: typeof results = [];
      for (const p of results) {
        if (await isDoctorAuthorizedForPatient(user, p.patientId || p.legacyPatientId || p.id)) {
          allowed.push(p);
        }
      }
      results = allowed;
    }

    if (q && typeof q === 'string' && q.trim()) {
      const query = q.trim().toLowerCase();
      results = results.filter(p =>
        (p.name && p.name.toLowerCase().includes(query)) ||
        (p.patientId && p.patientId.toLowerCase().includes(query)) ||
        (p.legacyPatientId && p.legacyPatientId.toLowerCase().includes(query)) ||
        (p.phone && p.phone.toLowerCase().includes(query)) ||
        (p.email && p.email.toLowerCase().includes(query))
      );
    }

    const safePatients = results.map(p => {
      const latestVitals = p.vitals_records[0] || null;
      return {
        id: p.id,
        patientId: p.patientId,
        legacyPatientId: p.legacyPatientId,
        name: p.name,
        dateOfBirth: p.dateOfBirth,
        age: p.age || calculateAge(p.dateOfBirth),
        gender: p.gender,
        phone: p.phone,
        email: p.email,
        bloodGroup: p.bloodGroup,
        department: p.department || 'General Medicine',
        status: p.status || 'Active',
        createdAt: p.createdAt.toISOString(),
        latestVitals: latestVitals ? {
          height_cm: latestVitals.height_cm,
          weight_kg: latestVitals.weight_kg,
          bmi: latestVitals.bmi,
          bmi_category: latestVitals.bmi_category,
          blood_pressure: `${latestVitals.blood_pressure_systolic}/${latestVitals.blood_pressure_diastolic}`,
          recorded_at: latestVitals.recorded_at.toISOString(),
        } : null,
      };
    });

    return res.json({ success: true, total: safePatients.length, patients: safePatients });
  } catch (error) {
    console.error('Fetch patients error:', error);
    return res.status(500).json({ error: 'Failed to retrieve patient directory' });
  }
});

// 2. GET /api/patients/:id
router.get('/:id', authenticateUser, async (req: Request, res: Response) => {
  try {
    const paramId = req.params.id;
    const user = req.user!;
    const patient = await findPatientByAnyId(paramId);

    if (!patient) {
      return res.status(404).json({ error: 'Patient record not found' });
    }

    if (user.role === 'patient') {
      if (!isPatientOwner(user, patient)) {
        return res.status(403).json({
          error: 'Access denied (IDOR Protection): You are only authorized to access your own patient profile.',
        });
      }
    } else if (user.role === 'doctor') {
      if (!(await isDoctorAuthorizedForPatient(user, patient.patientId || patient.legacyPatientId || patient.id))) {
        return res.status(403).json({
          error: 'Access denied: You are not authorized to view this patient profile.',
        });
      }
    }

    const candidateIds = Array.from(new Set([patient.patientId, patient.legacyPatientId, patient.id].filter(Boolean) as string[]));

    const [linkedAppointments, linkedReports, linkedVitals] = await Promise.all([
      prisma.appointments.findMany({
        where: {
          OR: [
            { patientId: { in: candidateIds } },
            ...(patient.email ? [{ email: { equals: patient.email, mode: 'insensitive' as const } }] : []),
          ],
        },
        orderBy: { createdAt: 'desc' },
      }),
      prisma.medical_reports.findMany({
        where: { patientId: { in: candidateIds } },
        orderBy: { uploadTimestamp: 'desc' },
      }),
      getPatientVitalsRecords(patient),
    ]);

    if (user.role === 'admin' || user.role === 'doctor') {
      await logAuditEvent({
        userId: user.id,
        userName: user.name,
        userRole: user.role,
        action: 'PATIENT_PROFILE_VIEWED',
        patientId: patient.patientId,
        details: `Accessed clinical profile for ${patient.name} (${patient.patientId})`,
      });
    }

    return res.json({
      success: true,
      patient: {
        ...serializePatient(patient),
        age: patient.age || calculateAge(patient.dateOfBirth),
        appointments: linkedAppointments.map(a => ({ ...a, createdAt: a.createdAt.toISOString() })),
        reports: linkedReports.map(r => ({
          ...r,
          uploadTimestamp: r.uploadTimestamp.toISOString(),
          sharedTimestamp: r.sharedTimestamp.toISOString(),
        })),
        vitals: linkedVitals[0] || null,
        vitalsHistory: linkedVitals,
      },
    });
  } catch (error) {
    console.error('Get patient profile error:', error);
    return res.status(500).json({ error: 'Failed to load patient profile' });
  }
});

// 3. GET /api/patients/:id/vitals
router.get('/:id/vitals', authenticateUser, async (req: Request, res: Response) => {
  try {
    const paramId = req.params.id;
    const user = req.user!;
    const patient = await findPatientByAnyId(paramId);

    if (!patient) {
      return res.status(404).json({ error: 'Patient record not found' });
    }

    if (user.role === 'patient') {
      if (!isPatientOwner(user, patient)) {
        return res.status(403).json({ error: 'Access denied (IDOR Protection): You can only view your own clinical vitals.' });
      }
    } else if (user.role === 'doctor') {
      if (!(await isDoctorAuthorizedForPatient(user, patient.patientId || patient.legacyPatientId || patient.id))) {
        return res.status(403).json({ error: 'Access denied: You are not authorized to view vitals for this patient.' });
      }
    }

    const vitalsList = await getPatientVitalsRecords(patient);
    return res.json({
      success: true,
      patientId: patient.patientId,
      patientName: patient.name,
      age: patient.age || calculateAge(patient.dateOfBirth),
      latestVitals: vitalsList[0] || null,
      history: vitalsList,
      disclaimer: 'BMI is a screening measure and should be interpreted by a qualified healthcare professional.',
    });
  } catch (error) {
    console.error('Get patient vitals error:', error);
    return res.status(500).json({ error: 'Failed to retrieve patient vitals' });
  }
});

// 4. POST /api/patients/:id/vitals
router.post('/:id/vitals', authenticateUser, requireRole(['doctor', 'admin']), async (req: Request, res: Response) => {
  try {
    const paramId = req.params.id;
    const user = req.user!;
    const patient = await findPatientByAnyId(paramId);

    if (!patient) {
      return res.status(404).json({ error: 'Patient record not found' });
    }

    if (user.role === 'doctor') {
      if (!(await isDoctorAuthorizedForPatient(user, patient.patientId || patient.legacyPatientId || patient.id))) {
        return res.status(403).json({ error: 'Access denied: You can only record vitals for patients assigned to your care.' });
      }
    }

    const patientAge = patient.age || calculateAge(patient.dateOfBirth) || 30;
    const validation = validateVitalsInput(req.body, patientAge);
    if (!validation.isValid) {
      return res.status(400).json({ error: 'Validation failed for clinical vitals.', validationErrors: validation.errors });
    }

    const height_cm = Number(req.body.height_cm);
    const weight_kg = Number(req.body.weight_kg);
    const systolic = req.body.blood_pressure_systolic ? Number(req.body.blood_pressure_systolic) : 120;
    const diastolic = req.body.blood_pressure_diastolic ? Number(req.body.blood_pressure_diastolic) : 80;
    const heartRate = req.body.heart_rate ? Number(req.body.heart_rate) : 72;
    const temperature = req.body.temperature ? Number(req.body.temperature) : 98.6;
    const spo2 = req.body.spo2 ? Number(req.body.spo2) : 98;
    const notes = (req.body.notes || '').trim();

    const bmi = calculateBMI(height_cm, weight_kg);
    const { category, isPediatric } = getBMICategory(bmi, patientAge);

    const created = await prisma.vitals_records.create({
      data: {
        id: `vit_${uuidv4().slice(0, 8)}`,
        patientId: patient.patientId,
        legacyPatientId: patient.legacyPatientId,
        height_cm,
        weight_kg,
        bmi,
        bmi_category: category,
        is_pediatric: isPediatric,
        blood_pressure_systolic: systolic,
        blood_pressure_diastolic: diastolic,
        heart_rate: heartRate,
        temperature,
        spo2,
        recorded_by: user.id || user.doctorId || 'doc_clinical_staff',
        recorded_by_name: user.name || 'Attending Physician',
        recorded_at: new Date(),
        notes: notes || null,
      },
    });

    await logAuditEvent({
      userId: user.id,
      userName: user.name,
      userRole: user.role,
      action: 'PATIENT_VITALS_RECORDED',
      patientId: patient.patientId,
      details: `Clinical vitals recorded: Height ${height_cm}cm, Weight ${weight_kg}kg, BMI ${bmi} (${category}), BP ${systolic}/${diastolic} mmHg`,
    });

    return res.status(201).json({
      success: true,
      message: `Vitals recorded successfully. Calculated BMI: ${bmi} (${category})`,
      vitals: serializeVitals(created),
      disclaimer: 'BMI is a screening measure and should be interpreted by a qualified healthcare professional.',
    });
  } catch (error) {
    console.error('Record vitals error:', error);
    return res.status(500).json({ error: 'Failed to save clinical vitals' });
  }
});

// 5. POST /api/patients
router.post('/', authenticateUser, requireRole(['admin', 'doctor']), async (req: Request, res: Response) => {
  try {
    const user = req.user!;
    const {
      name,
      dateOfBirth,
      dob,
      gender,
      phone,
      email,
      address,
      emergencyContactName,
      emergencyContactPhone,
      bloodGroup,
      allergies,
      existingConditions,
      department,
    } = req.body;

    const resolvedDob = (dateOfBirth || dob || '').trim();
    if (!name || typeof name !== 'string' || !name.trim()) {
      return res.status(400).json({ error: 'Patient Full Name is required.' });
    }
    if (!resolvedDob) {
      return res.status(400).json({ error: 'Date of Birth is required.' });
    }
    const parsedDob = new Date(resolvedDob);
    if (isNaN(parsedDob.getTime())) {
      return res.status(400).json({ error: 'Please provide a valid Date of Birth.' });
    }
    if (parsedDob > new Date()) {
      return res.status(400).json({ error: 'Date of Birth cannot be in the future.' });
    }
    if (!gender || typeof gender !== 'string') {
      return res.status(400).json({ error: 'Gender is required.' });
    }
    if (!phone || typeof phone !== 'string' || phone.trim().length < 8) {
      return res.status(400).json({ error: 'A valid contact phone number is required (at least 8 digits).' });
    }
    if (email && typeof email === 'string' && email.trim()) {
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(email.trim())) {
        return res.status(400).json({ error: 'Please enter a valid email address format.' });
      }
    }

    const cleanPhone = phone.trim();
    const cleanEmail = (email || '').trim().toLowerCase();
    const cleanPhoneDigits = cleanPhone.replace(/\D/g, '');

    const allPatients = await prisma.patients.findMany({ where: { patientId: { not: 'SYSTEM' } } });
    const duplicate = allPatients.find(p => {
      const existingDigits = (p.phone || '').replace(/\D/g, '');
      const phoneMatch = cleanPhoneDigits && existingDigits && cleanPhoneDigits === existingDigits;
      const emailMatch = cleanEmail && p.email && cleanEmail === p.email.toLowerCase();
      return phoneMatch || emailMatch;
    });

    if (duplicate) {
      return res.status(409).json({
        error: 'Patient may already exist',
        message: `A patient record with this ${cleanEmail && duplicate.email?.toLowerCase() === cleanEmail ? 'email address' : 'phone number'} is already registered.`,
        existingPatient: {
          id: duplicate.id,
          patientId: duplicate.patientId,
          name: duplicate.name,
          phone: duplicate.phone,
          email: duplicate.email,
          department: duplicate.department,
        },
      });
    }

    const patientId = await generateUniquePatientId();
    const now = new Date();
    const newPatient = await prisma.patients.create({
      data: {
        id: `pat_${uuidv4().slice(0, 8)}`,
        patientId,
        legacyPatientId: patientId,
        name: name.trim(),
        dateOfBirth: resolvedDob,
        age: calculateAge(resolvedDob),
        gender: gender.trim(),
        phone: cleanPhone,
        email: cleanEmail || null,
        address: (address || '').trim() || 'NovaCare Outpatient Care',
        emergencyContactName: (emergencyContactName || '').trim() || null,
        emergencyContactPhone: (emergencyContactPhone || '').trim() || null,
        bloodGroup: bloodGroup || 'O+',
        allergies: Array.isArray(allergies) ? allergies : (allergies ? [allergies] : []),
        existingConditions: Array.isArray(existingConditions) ? existingConditions : (existingConditions ? [existingConditions] : []),
        department: department || 'General Medicine',
        status: 'Active',
        createdAt: now,
        updatedAt: now,
      },
    });

    await logAuditEvent({
      userId: user.id,
      userName: user.name,
      userRole: user.role,
      action: 'PATIENT_CREATED',
      patientId,
      details: `New patient registered: ${newPatient.name} (${patientId}) in ${newPatient.department}`,
    });

    return res.status(201).json({
      success: true,
      message: `Patient ${newPatient.name} registered successfully with ID ${patientId}.`,
      patient: serializePatient(newPatient),
    });
  } catch (error) {
    console.error('Create patient error:', error);
    return res.status(500).json({ error: 'Failed to register patient in hospital database' });
  }
});

// 6. PATCH /api/patients/:id
router.patch('/:id', authenticateUser, async (req: Request, res: Response) => {
  try {
    const user = req.user!;
    const paramId = req.params.id;
    const patient = await findPatientByAnyId(paramId);

    if (!patient) {
      return res.status(404).json({ error: 'Patient record not found' });
    }

    const updateData: Record<string, any> = { updatedAt: new Date() };

    if (user.role === 'patient') {
      if (!isPatientOwner(user, patient)) {
        return res.status(403).json({ error: 'Access denied (IDOR Protection): You can only update your own patient contact information.' });
      }
      const { phone, email, address, emergencyContactName, emergencyContactPhone } = req.body;
      if (phone) updateData.phone = phone.trim();
      if (email !== undefined) updateData.email = email.trim().toLowerCase() || null;
      if (address !== undefined) updateData.address = address.trim();
      if (emergencyContactName !== undefined) updateData.emergencyContactName = emergencyContactName.trim();
      if (emergencyContactPhone !== undefined) updateData.emergencyContactPhone = emergencyContactPhone.trim();
    } else {
      if (user.role === 'doctor') {
        if (!(await isDoctorAuthorizedForPatient(user, patient.patientId || patient.legacyPatientId || patient.id))) {
          return res.status(403).json({ error: 'Access denied: You are not authorized to edit this patient record.' });
        }
      }
      const {
        name,
        dateOfBirth,
        gender,
        phone,
        email,
        address,
        emergencyContactName,
        emergencyContactPhone,
        bloodGroup,
        allergies,
        existingConditions,
        department,
        status,
      } = req.body;

      if (name && typeof name === 'string' && name.trim()) updateData.name = name.trim();
      if (dateOfBirth && typeof dateOfBirth === 'string') {
        const parsedDob = new Date(dateOfBirth);
        if (!isNaN(parsedDob.getTime()) && parsedDob <= new Date()) {
          updateData.dateOfBirth = dateOfBirth;
          updateData.age = calculateAge(dateOfBirth);
        }
      }
      if (gender) updateData.gender = gender;
      if (phone) updateData.phone = phone.trim();
      if (email !== undefined) updateData.email = email.trim().toLowerCase() || null;
      if (address !== undefined) updateData.address = address.trim();
      if (emergencyContactName !== undefined) updateData.emergencyContactName = emergencyContactName.trim();
      if (emergencyContactPhone !== undefined) updateData.emergencyContactPhone = emergencyContactPhone.trim();
      if (bloodGroup) updateData.bloodGroup = bloodGroup;
      if (allergies) updateData.allergies = Array.isArray(allergies) ? allergies : [allergies];
      if (existingConditions) updateData.existingConditions = Array.isArray(existingConditions) ? existingConditions : [existingConditions];
      if (department) updateData.department = department;
      if (status) updateData.status = status;
    }

    const updated = await prisma.patients.update({
      where: { id: patient.id },
      data: updateData,
    });

    await logAuditEvent({
      userId: user.id,
      userName: user.name,
      userRole: user.role,
      action: 'PATIENT_UPDATED',
      patientId: patient.patientId,
      details: `Updated profile for ${updated.name} (${updated.patientId})`,
    });

    return res.json({
      success: true,
      message: `Patient record for ${updated.name} updated successfully.`,
      patient: serializePatient(updated),
    });
  } catch (error) {
    console.error('Update patient error:', error);
    return res.status(500).json({ error: 'Failed to update patient record' });
  }
});

// 7. GET /api/patients/:id/audit
router.get('/:id/audit', authenticateUser, requireRole(['admin']), async (req: Request, res: Response) => {
  try {
    const paramId = req.params.id;
    const patient = await findPatientByAnyId(paramId);

    const matchIds = new Set<string>([paramId, 'SYSTEM']);
    if (patient) {
      if (patient.id) matchIds.add(patient.id);
      if (patient.patientId) matchIds.add(patient.patientId);
      if (patient.legacyPatientId) matchIds.add(patient.legacyPatientId);
    }

    const logs = await prisma.audit_logs.findMany({
      where: { patientId: { in: Array.from(matchIds) } },
      orderBy: { timestamp: 'desc' },
      take: 200,
    });

    const serialized = logs.map(l => ({ ...l, timestamp: l.timestamp.toISOString() }));
    return res.json({
      success: true,
      patientId: paramId,
      total: serialized.length,
      totalLogs: serialized.length,
      logs: serialized,
      auditTrail: serialized,
    });
  } catch (error) {
    console.error('Fetch patient audit logs error:', error);
    return res.status(500).json({ error: 'Failed to retrieve audit trail' });
  }
});

export default router;
