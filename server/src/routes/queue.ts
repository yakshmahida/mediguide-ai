import { Router, Request, Response } from 'express';
import {
  authenticateUser,
  requireRole,
  isPatientOwner,
  isDoctorAuthorizedForPatient,
} from '../middleware/auth';
import {
  checkInPatient,
  getQueueEntryById,
  getPatientQueueEntries,
  getDoctorQueue,
  callNextPatient,
  updateQueueEntryStatus,
  updateQueueEntryPriority,
  updateDoctorStatus,
  getDepartmentQueueOverview,
  getAdminQueueOverview,
  registerRealtimeListener,
  QueueStatus,
  QueuePriority,
  DoctorStatus,
} from '../services/queueService';
import { logAuditEvent } from '../services/auditService';

const router = Router();

// 1. POST /api/queue/checkin
router.post('/checkin', authenticateUser, async (req: Request, res: Response) => {
  try {
    const user = req.user!;
    const {
      appointmentId,
      patientId,
      patientName,
      patientAge,
      patientGender,
      patientPhone,
      doctorId,
      doctorName,
      departmentId,
      departmentName,
      roomNumber,
      floor,
      counter,
      notes,
    } = req.body;

    let targetPatientId = user.patientId || user.id || 'PATIENT_A';
    let targetPatientName = user.name || 'Patient';

    if (user.role === 'admin' || user.role === 'doctor') {
      targetPatientId = patientId || targetPatientId;
      targetPatientName = patientName || targetPatientName;
    } else if (patientId && !isPatientOwner(user, patientId)) {
      return res.status(403).json({ error: 'Access denied: You can only check in for your own appointment.' });
    }

    if (!doctorId && !departmentId && !appointmentId) {
      return res.status(400).json({ error: 'Doctor ID, Department ID, or Appointment ID is required for check-in.' });
    }

    const result = await checkInPatient({
      patientId: targetPatientId,
      patientName: targetPatientName,
      patientAge: patientAge || 35,
      patientGender: patientGender || 'Other',
      patientPhone,
      appointmentId,
      doctorId: doctorId || 'dr_ananya_sharma',
      doctorName,
      departmentId: departmentId || 'cardiology',
      departmentName,
      roomNumber,
      floor,
      counter,
      priority: 'NORMAL',
      notes,
    });

    if (!result.success) {
      return res.status(400).json({ error: result.error || 'Check-in failed' });
    }

    await logAuditEvent({
      userId: user.id,
      userName: user.name,
      userRole: user.role,
      action: 'QUEUE_CHECKIN',
      patientId: targetPatientId,
      details: `Checked in with token ${result.entry?.tokenNumber} (${result.entry?.departmentName})`,
    });

    return res.status(201).json({
      success: true,
      message: `Check-in successful! Token ${result.entry?.tokenNumber} issued.`,
      entry: result.entry,
    });
  } catch (err) {
    console.error('Check-in error:', err);
    return res.status(500).json({ error: 'Internal server error during queue check-in' });
  }
});

// 2. GET /api/queue/my
router.get('/my', authenticateUser, async (req: Request, res: Response) => {
  try {
    const user = req.user!;
    const patientId = user.patientId || user.id || 'PATIENT_A';
    const entries = await getPatientQueueEntries(patientId);
    const activeEntry = entries.find(e => ['WAITING', 'CALLED', 'IN_CONSULTATION'].includes(e.status)) || null;

    return res.json({ success: true, patientId, activeEntry, history: entries });
  } catch (err) {
    console.error('Fetch my queue error:', err);
    return res.status(500).json({ error: 'Failed to retrieve queue information' });
  }
});

// 3. GET /api/queue/doctor/:doctorId
router.get('/doctor/:doctorId', authenticateUser, requireRole(['doctor', 'admin']), async (req: Request, res: Response) => {
  try {
    const user = req.user!;
    const requestedDoctorId = req.params.doctorId;

    if (user.role === 'doctor') {
      const isOwner = user.doctorId === requestedDoctorId || (user.name && user.name.toLowerCase().includes(requestedDoctorId.toLowerCase()));
      if (!isOwner) {
        return res.status(403).json({ error: 'Access denied: Doctors can only view and manage their own assigned queue.' });
      }
    }

    const dateStr = typeof req.query.date === 'string' ? req.query.date : undefined;
    const queueData = await getDoctorQueue(requestedDoctorId, dateStr);
    return res.json({ success: true, ...queueData });
  } catch (err) {
    console.error('Fetch doctor queue error:', err);
    return res.status(500).json({ error: 'Failed to retrieve doctor queue' });
  }
});

// 4. POST /api/queue/doctor/call-next & /api/queue/call-next
router.post(['/doctor/call-next', '/call-next'], authenticateUser, requireRole(['doctor', 'admin']), async (req: Request, res: Response) => {
  try {
    const user = req.user!;
    const doctorId = user.role === 'doctor'
      ? (user.doctorId || 'dr_suresh_kumar')
      : (req.body.doctorId || user.doctorId || 'dr_suresh_kumar');

    if (user.role === 'doctor' && req.body.doctorId && req.body.doctorId !== user.doctorId) {
      return res.status(403).json({ error: 'Access denied: You cannot advance another doctor’s queue.' });
    }

    const result = await callNextPatient(doctorId);
    if (!result.success) {
      return res.status(400).json({ error: result.error || 'No patients waiting in queue.' });
    }

    await logAuditEvent({
      userId: user.id,
      userName: user.name,
      userRole: user.role,
      action: 'QUEUE_PATIENT_CALLED',
      patientId: result.entry?.patientId || 'SYSTEM',
      details: `Called next patient: Token ${result.entry?.tokenNumber}`,
    });

    return res.json({
      success: true,
      message: `Patient called: Token ${result.entry?.tokenNumber}`,
      entry: result.entry,
    });
  } catch (err) {
    console.error('Call next error:', err);
    return res.status(500).json({ error: 'Failed to call next patient' });
  }
});

// 5. POST /api/queue/entry/:id/status
router.post('/entry/:id/status', authenticateUser, async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const { status } = req.body;
    const user = req.user!;

    if (!status || typeof status !== 'string') {
      return res.status(400).json({ error: 'Target status string is required' });
    }

    const validStatuses: QueueStatus[] = [
      'WAITING', 'CALLED', 'IN_CONSULTATION', 'COMPLETED', 'SKIPPED', 'CANCELLED', 'NO_SHOW',
    ];
    if (!validStatuses.includes(status as QueueStatus)) {
      return res.status(400).json({ error: `Invalid status '${status}'. Allowed: ${validStatuses.join(', ')}` });
    }

    const entry = await getQueueEntryById(id);
    if (!entry) {
      return res.status(404).json({ error: 'Queue entry not found' });
    }

    if (user.role === 'patient') {
      if (status !== 'CANCELLED') {
        return res.status(403).json({ error: 'Patients are only authorized to cancel their own queue entry.' });
      }
      if (!isPatientOwner(user, entry.patientId)) {
        return res.status(403).json({ error: 'Access denied: You are only authorized to cancel your own queue entry.' });
      }
    } else if (user.role === 'doctor') {
      const isAuthorizedDoctor =
        entry.doctorId === user.doctorId ||
        (user.name && entry.doctorName?.toLowerCase() === user.name.toLowerCase());
      if (!isAuthorizedDoctor) {
        return res.status(403).json({ error: 'Access denied: You are not authorized to update another doctor’s queue entry.' });
      }
    }

    const result = await updateQueueEntryStatus(id, status as QueueStatus, user.id, user.role);
    if (!result.success) {
      return res.status(400).json({ error: result.error });
    }

    await logAuditEvent({
      userId: user.id,
      userName: user.name,
      userRole: user.role,
      action: 'QUEUE_STATUS_UPDATED',
      patientId: entry.patientId,
      details: `Updated token ${entry.tokenNumber} status from ${entry.status} to ${status}`,
    });

    return res.json({
      success: true,
      message: `Queue status updated to ${status}`,
      entry: result.entry,
    });
  } catch (err) {
    console.error('Update status error:', err);
    return res.status(500).json({ error: 'Failed to update queue entry status' });
  }
});

// 6. POST /api/queue/entry/:id/priority
router.post('/entry/:id/priority', authenticateUser, requireRole(['doctor', 'admin']), async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const { priority } = req.body;
    const user = req.user!;

    if (!['NORMAL', 'PRIORITY', 'EMERGENCY'].includes(priority)) {
      return res.status(400).json({ error: 'Invalid priority. Must be NORMAL, PRIORITY, or EMERGENCY' });
    }

    const entry = await getQueueEntryById(id);
    if (!entry) {
      return res.status(404).json({ error: 'Queue entry not found' });
    }

    if (user.role === 'doctor') {
      const isAuthorizedDoctor =
        entry.doctorId === user.doctorId ||
        (user.name && entry.doctorName?.toLowerCase() === user.name.toLowerCase());
      if (!isAuthorizedDoctor) {
        return res.status(403).json({ error: 'Access denied: You are not authorized to update priority for another doctor’s patient.' });
      }
    }

    const result = await updateQueueEntryPriority(id, priority as QueuePriority);
    if (!result.success) {
      return res.status(400).json({ error: result.error });
    }

    await logAuditEvent({
      userId: user.id,
      userName: user.name,
      userRole: user.role,
      action: 'QUEUE_PRIORITY_UPDATED',
      patientId: entry.patientId,
      details: `Updated token ${entry.tokenNumber} priority to ${priority}`,
    });

    return res.json({
      success: true,
      message: `Priority updated to ${priority}`,
      entry: result.entry,
    });
  } catch (err) {
    console.error('Update priority error:', err);
    return res.status(500).json({ error: 'Failed to update priority' });
  }
});

// 7. POST /api/queue/doctor/status
router.post('/doctor/status', authenticateUser, requireRole(['doctor', 'admin']), async (req: Request, res: Response) => {
  try {
    const user = req.user!;
    const { doctorId, status } = req.body;
    const targetDocId = user.role === 'doctor'
      ? (user.doctorId || 'dr_suresh_kumar')
      : (doctorId || user.doctorId || 'dr_suresh_kumar');

    if (!['AVAILABLE', 'WITH_PATIENT', 'ON_BREAK', 'OFFLINE', 'OFF_DUTY'].includes(status)) {
      return res.status(400).json({ error: 'Invalid doctor status. Allowed: AVAILABLE, WITH_PATIENT, ON_BREAK, OFFLINE' });
    }

    const result = await updateDoctorStatus(targetDocId, status as DoctorStatus);
    if (!result.success) {
      return res.status(400).json({ error: result.error });
    }

    return res.json({
      success: true,
      message: `Doctor status updated to ${status}`,
      availability: result.availability,
    });
  } catch (err) {
    console.error('Update doctor status error:', err);
    return res.status(500).json({ error: 'Failed to update doctor availability' });
  }
});

// 8. GET /api/queue/department/:departmentId
router.get('/department/:departmentId', async (req: Request, res: Response) => {
  try {
    const { departmentId } = req.params;
    const overview = await getDepartmentQueueOverview(departmentId);
    return res.json({ success: true, overview });
  } catch (err) {
    console.error('Department overview error:', err);
    return res.status(500).json({ error: 'Failed to retrieve department queue summary' });
  }
});

// 9. GET /api/queue/admin/overview
router.get('/admin/overview', authenticateUser, requireRole(['admin']), async (_req: Request, res: Response) => {
  try {
    const overview = await getAdminQueueOverview();
    return res.json({ success: true, ...overview });
  } catch (err) {
    console.error('Admin overview error:', err);
    return res.status(500).json({ error: 'Failed to retrieve admin queue overview' });
  }
});

// 10. GET /api/queue/stream (SSE)
router.get('/stream', (req: Request, res: Response) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  res.write(`data: ${JSON.stringify({ type: 'CONNECTED', timestamp: new Date().toISOString() })}\n\n`);

  const unregister = registerRealtimeListener((event) => {
    try {
      res.write(`data: ${JSON.stringify(event)}\n\n`);
    } catch {
      unregister();
    }
  });

  const heartbeat = setInterval(() => {
    try {
      res.write(`: heartbeat\n\n`);
    } catch {
      clearInterval(heartbeat);
      unregister();
    }
  }, 20000);

  req.on('close', () => {
    clearInterval(heartbeat);
    unregister();
    res.end();
  });
});

export default router;
