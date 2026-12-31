import { Router, Request, Response } from 'express';
import prisma from '../lib/prisma';
import { authenticateUser, isDoctorAuthorizedForPatient } from '../middleware/auth';
import { logAuditEvent } from '../services/auditService';

const router = Router();

export interface ServerJourneyStep {
  id: string;
  title: string;
  category: 'registration' | 'department_checkin' | 'consultation' | 'diagnostic' | 'pharmacy' | 'billing';
  description: string;
  status: 'completed' | 'current' | 'upcoming' | 'skipped';
  location: string;
  floor: number;
  building: string;
  wing: string;
  room?: string;
  counter?: string;
  estimatedWalkMinutes: number;
  distanceMeters: number;
  completedAt?: string;
  checkedInAt?: string;
  canCheckIn?: boolean;
}

export interface PatientJourneyData {
  patientId: string;
  patientName: string;
  appointmentId?: string;
  doctorName?: string;
  doctorId?: string;
  departmentName?: string;
  departmentId?: string;
  appointmentDate?: string;
  appointmentTime?: string;
  tokenNumber?: number | string;
  room?: string;
  floor?: number;
  currentStepIndex: number;
  steps: ServerJourneyStep[];
  updatedAt: string;
}

async function resolveCanonicalPatient(rawPatientId: string, fallbackName: string): Promise<{ patientId: string; name: string } | null> {
  const found = await prisma.patients.findFirst({
    where: {
      OR: [
        { patientId: rawPatientId },
        { legacyPatientId: rawPatientId },
        { id: rawPatientId },
      ],
    },
    select: { patientId: true, name: true },
  });
  if (found) return found;
  return { patientId: rawPatientId, name: fallbackName };
}

export async function generateJourneyForAppointment(
  patientId: string,
  patientName: string,
  appointment?: any
): Promise<PatientJourneyData> {
  const deptName = appointment?.departmentName || 'Cardiology';
  const docName = appointment?.doctorName || 'Dr. Ananya Sharma';
  const deptId = appointment?.department || 'cardiology';
  const room = appointment?.room || 'C305';
  const floor = appointment?.floor ?? 3;
  const token = appointment?.tokenNumber || 'C-42';
  const time = appointment?.time || appointment?.timeSlot || '4:30 PM';
  const date = appointment?.displayDate || appointment?.date || 'Today';

  const deptObj = await prisma.departments.findFirst({
    where: {
      OR: [
        { id: deptId },
        { name: { equals: deptName, mode: 'insensitive' } },
      ],
    },
  });

  const building = deptObj?.building || 'Main Block';
  const wing = deptObj?.wing || 'East Wing';
  const counter = deptObj?.counter || 'C1';

  const steps: ServerJourneyStep[] = [
    {
      id: 'step_registration',
      title: 'Registration & OPD Card',
      category: 'registration',
      description: 'Collect your daily outpatient consultation token and barcode card.',
      status: 'current',
      location: 'Ground Floor, Counter R1-R8',
      floor: 0,
      building: 'Main Block',
      wing: 'Central Atrium',
      counter: 'R1-R8',
      estimatedWalkMinutes: 2,
      distanceMeters: 50,
      canCheckIn: true,
    },
    {
      id: 'step_dept_checkin',
      title: `${deptName} Check-in`,
      category: 'department_checkin',
      description: `Report to the ${deptName} reception desk to confirm your arrival.`,
      status: 'upcoming',
      location: `Floor ${floor === 0 ? 'G' : floor} · ${building} · ${wing}`,
      floor,
      building,
      wing,
      counter,
      estimatedWalkMinutes: 4,
      distanceMeters: 180,
      canCheckIn: true,
    },
    {
      id: 'step_consultation',
      title: `Doctor Consultation (${docName})`,
      category: 'consultation',
      description: `In-person clinical evaluation with ${docName} in Room ${room}.`,
      status: 'upcoming',
      location: `Floor ${floor === 0 ? 'G' : floor} · Room ${room}`,
      floor,
      building,
      wing,
      room,
      estimatedWalkMinutes: 1,
      distanceMeters: 20,
      canCheckIn: true,
    },
    {
      id: 'step_diagnostic',
      title: 'Diagnostic Test / Investigation',
      category: 'diagnostic',
      description: 'Prescribed lab investigation and medical diagnostic imaging.',
      status: 'upcoming',
      location: 'Floor 2 · Diagnostic Block · East Wing',
      floor: 2,
      building: 'Diagnostic Block',
      wing: 'East Wing',
      room: 'Room 204 (Lab & Radiology)',
      estimatedWalkMinutes: 5,
      distanceMeters: 240,
      canCheckIn: true,
    },
    {
      id: 'step_pharmacy',
      title: 'Dispensary & Pharmacy',
      category: 'pharmacy',
      description: 'Collect prescribed pharmaceuticals and discharge instructions.',
      status: 'upcoming',
      location: 'Ground Floor · Counter PH1',
      floor: 0,
      building: 'Main Block',
      wing: 'North Wing',
      counter: 'PH1',
      estimatedWalkMinutes: 3,
      distanceMeters: 120,
      canCheckIn: true,
    },
    {
      id: 'step_billing',
      title: 'Billing & Cashier',
      category: 'billing',
      description: 'Complete final consultation payment and insurance claims receipt.',
      status: 'upcoming',
      location: 'Ground Floor · Counter B1',
      floor: 0,
      building: 'Main Block',
      wing: 'Central Atrium',
      counter: 'B1',
      estimatedWalkMinutes: 2,
      distanceMeters: 60,
      canCheckIn: true,
    },
  ];

  return {
    patientId,
    patientName,
    appointmentId: appointment?.id || 'APP-2026-00124',
    doctorName: docName,
    doctorId: appointment?.doctorId || 'dr_ananya_sharma',
    departmentName: deptName,
    departmentId: deptId,
    appointmentDate: date,
    appointmentTime: time,
    tokenNumber: String(token),
    room,
    floor,
    currentStepIndex: 0,
    steps,
    updatedAt: new Date().toISOString(),
  };
}

function serializeDbJourney(row: any): PatientJourneyData {
  return {
    patientId: row.patientId,
    patientName: row.patientName,
    appointmentId: row.appointmentId ?? undefined,
    doctorName: row.doctorName ?? undefined,
    doctorId: row.doctorId ?? undefined,
    departmentName: row.departmentName ?? undefined,
    departmentId: row.departmentId ?? undefined,
    appointmentDate: row.appointmentDate ?? undefined,
    appointmentTime: row.appointmentTime ?? undefined,
    tokenNumber: row.tokenNumber ?? undefined,
    room: row.room ?? undefined,
    floor: row.floor ?? undefined,
    currentStepIndex: row.currentStepIndex,
    steps: row.steps as ServerJourneyStep[],
    updatedAt: row.updatedAt instanceof Date ? row.updatedAt.toISOString() : row.updatedAt,
  };
}

async function saveJourneyToDb(journey: PatientJourneyData): Promise<PatientJourneyData> {
  // Check FK patient existence before persisting
  const patientExists = await prisma.patients.findUnique({
    where: { patientId: journey.patientId },
    select: { patientId: true },
  });
  if (!patientExists) {
    return journey;
  }

  const saved = await prisma.patient_journeys.upsert({
    where: { patientId: journey.patientId },
    create: {
      patientId: journey.patientId,
      patientName: journey.patientName,
      appointmentId: journey.appointmentId ?? null,
      doctorName: journey.doctorName ?? null,
      doctorId: journey.doctorId ?? null,
      departmentName: journey.departmentName ?? null,
      departmentId: journey.departmentId ?? null,
      appointmentDate: journey.appointmentDate ?? null,
      appointmentTime: journey.appointmentTime ?? null,
      tokenNumber: journey.tokenNumber !== undefined ? String(journey.tokenNumber) : null,
      room: journey.room ?? null,
      floor: journey.floor ?? null,
      currentStepIndex: journey.currentStepIndex,
      steps: journey.steps as any,
      updatedAt: new Date(),
    },
    update: {
      patientName: journey.patientName,
      appointmentId: journey.appointmentId ?? null,
      doctorName: journey.doctorName ?? null,
      doctorId: journey.doctorId ?? null,
      departmentName: journey.departmentName ?? null,
      departmentId: journey.departmentId ?? null,
      appointmentDate: journey.appointmentDate ?? null,
      appointmentTime: journey.appointmentTime ?? null,
      tokenNumber: journey.tokenNumber !== undefined ? String(journey.tokenNumber) : null,
      room: journey.room ?? null,
      floor: journey.floor ?? null,
      currentStepIndex: journey.currentStepIndex,
      steps: journey.steps as any,
      updatedAt: new Date(),
    },
  });

  return serializeDbJourney(saved);
}

// 1. GET /api/journey
router.get('/', authenticateUser, async (req: Request, res: Response) => {
  try {
    const user = req.user!;
    let requestedPatientId = user.patientId || user.id || 'DEMO_PATIENT';

    if (user.role === 'admin') {
      if (req.query.patientId && typeof req.query.patientId === 'string') {
        requestedPatientId = req.query.patientId;
      }
    } else if (user.role === 'doctor') {
      if (req.query.patientId && typeof req.query.patientId === 'string') {
        if (!(await isDoctorAuthorizedForPatient(user, req.query.patientId))) {
          return res.status(403).json({ error: 'Access denied: You are not authorized to view this patient journey.' });
        }
        requestedPatientId = req.query.patientId;
      }
    }

    const canonical = await resolveCanonicalPatient(requestedPatientId, user.name || 'Patient');
    const targetPatientId = canonical?.patientId || requestedPatientId;
    const existing = await prisma.patient_journeys.findUnique({ where: { patientId: targetPatientId } });

    if (existing) {
      return res.json({ success: true, journey: serializeDbJourney(existing) });
    }

    // Seed initial journey from latest confirmed appointment if available
    const latestApt = await prisma.appointments.findFirst({
      where: {
        patientId: { in: [targetPatientId, requestedPatientId] },
        status: { not: 'Cancelled' },
      },
      orderBy: { createdAt: 'desc' },
    });

    const generated = await generateJourneyForAppointment(
      targetPatientId,
      canonical?.name || user.name || 'Patient',
      latestApt || undefined
    );
    const saved = await saveJourneyToDb(generated);
    return res.json({ success: true, journey: saved });
  } catch (error) {
    console.error('Get journey error:', error);
    return res.status(500).json({ error: 'Failed to retrieve patient journey' });
  }
});

// 2. POST /api/journey/checkin
router.post('/checkin', authenticateUser, async (req: Request, res: Response) => {
  try {
    const user = req.user!;
    const rawTarget = user.role === 'patient'
      ? (user.patientId || user.id || 'DEMO_PATIENT')
      : (req.body.patientId || user.patientId || 'DEMO_PATIENT');

    if (user.role === 'doctor' && !(await isDoctorAuthorizedForPatient(user, rawTarget))) {
      return res.status(403).json({ error: 'Access denied: Unauthorized patient.' });
    }

    const canonical = await resolveCanonicalPatient(rawTarget, user.name || 'Patient');
    const targetPatientId = canonical?.patientId || rawTarget;
    const { stepId } = req.body;

    const existing = await prisma.patient_journeys.findUnique({ where: { patientId: targetPatientId } });
    const journey = existing
      ? serializeDbJourney(existing)
      : await generateJourneyForAppointment(targetPatientId, canonical?.name || user.name || 'Patient');

    const stepIndex = journey.steps.findIndex(s => s.id === stepId);
    if (stepIndex === -1) {
      return res.status(404).json({ error: 'Journey step not found' });
    }

    const now = new Date();
    const timeFormatted = now.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true });
    journey.steps[stepIndex].status = 'completed';
    journey.steps[stepIndex].completedAt = timeFormatted;
    journey.steps[stepIndex].checkedInAt = timeFormatted;

    let nextIndex = -1;
    for (let i = stepIndex + 1; i < journey.steps.length; i++) {
      if (journey.steps[i].status === 'upcoming') {
        journey.steps[i].status = 'current';
        nextIndex = i;
        break;
      }
    }
    journey.currentStepIndex = nextIndex !== -1 ? nextIndex : journey.steps.length - 1;
    journey.updatedAt = now.toISOString();

    const saved = await saveJourneyToDb(journey);
    await logAuditEvent({
      userId: user.id,
      userName: user.name,
      userRole: user.role,
      action: 'JOURNEY_CHECKIN',
      patientId: targetPatientId,
      details: `Checked in at journey step ${stepId}`,
    });

    return res.json({
      success: true,
      message: `Checked in at ${timeFormatted}`,
      checkedInAt: timeFormatted,
      journey: saved,
    });
  } catch (error) {
    console.error('Journey checkin error:', error);
    return res.status(500).json({ error: 'Failed to update patient journey' });
  }
});

// 3. POST /api/journey/step/:stepId
router.post('/step/:stepId', authenticateUser, async (req: Request, res: Response) => {
  try {
    const user = req.user!;
    const rawTarget = user.role === 'patient'
      ? (user.patientId || user.id || 'DEMO_PATIENT')
      : (req.body.patientId || user.patientId || 'DEMO_PATIENT');

    if (user.role === 'doctor' && !(await isDoctorAuthorizedForPatient(user, rawTarget))) {
      return res.status(403).json({ error: 'Access denied: Unauthorized patient.' });
    }

    const canonical = await resolveCanonicalPatient(rawTarget, user.name || 'Patient');
    const targetPatientId = canonical?.patientId || rawTarget;
    const { stepId } = req.params;
    const { status } = req.body;

    const existing = await prisma.patient_journeys.findUnique({ where: { patientId: targetPatientId } });
    if (!existing) {
      return res.status(404).json({ error: 'Journey not found' });
    }

    const journey = serializeDbJourney(existing);
    const step = journey.steps.find(s => s.id === stepId);
    if (!step) {
      return res.status(404).json({ error: 'Journey step not found' });
    }

    step.status = status;
    if (status === 'completed' && !step.completedAt) {
      step.completedAt = new Date().toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true });
    }
    journey.updatedAt = new Date().toISOString();

    const saved = await saveJourneyToDb(journey);
    return res.json({ success: true, message: `Step status updated to ${status}`, journey: saved });
  } catch (error) {
    console.error('Update journey step error:', error);
    return res.status(500).json({ error: 'Failed to update journey step' });
  }
});

// 4. POST /api/journey/bind-appointment
router.post('/bind-appointment', authenticateUser, async (req: Request, res: Response) => {
  try {
    const user = req.user!;
    const rawTarget = user.role === 'patient'
      ? (user.patientId || user.id || 'DEMO_PATIENT')
      : (req.body.patientId || user.patientId || 'DEMO_PATIENT');

    if (user.role === 'doctor' && !(await isDoctorAuthorizedForPatient(user, rawTarget))) {
      return res.status(403).json({ error: 'Access denied: Unauthorized patient.' });
    }

    const { appointment } = req.body;
    if (!appointment) {
      return res.status(400).json({ error: 'Appointment object is required' });
    }

    const canonical = await resolveCanonicalPatient(rawTarget, user.name || appointment.patientName || 'Patient');
    const targetPatientId = canonical?.patientId || rawTarget;
    const journey = await generateJourneyForAppointment(targetPatientId, canonical?.name || user.name || 'Patient', appointment);
    const saved = await saveJourneyToDb(journey);

    return res.json({
      success: true,
      message: 'Journey successfully synchronized with appointment',
      journey: saved,
    });
  } catch (error) {
    console.error('Bind appointment journey error:', error);
    return res.status(500).json({ error: 'Failed to synchronize journey with appointment' });
  }
});

// 5. POST /api/journey/reset
router.post('/reset', authenticateUser, async (req: Request, res: Response) => {
  try {
    const user = req.user!;
    const rawTarget = user.role === 'patient'
      ? (user.patientId || user.id || 'DEMO_PATIENT')
      : (req.body.patientId || user.patientId || 'DEMO_PATIENT');

    if (user.role === 'doctor' && !(await isDoctorAuthorizedForPatient(user, rawTarget))) {
      return res.status(403).json({ error: 'Access denied: Unauthorized patient.' });
    }

    const canonical = await resolveCanonicalPatient(rawTarget, user.name || 'Patient');
    const targetPatientId = canonical?.patientId || rawTarget;
    const existing = await prisma.patient_journeys.findUnique({ where: { patientId: targetPatientId } });

    const resetJourney = await generateJourneyForAppointment(
      targetPatientId,
      existing?.patientName || canonical?.name || user.name || 'Patient',
      existing ? {
        id: existing.appointmentId,
        doctorName: existing.doctorName,
        doctorId: existing.doctorId,
        departmentName: existing.departmentName,
        department: existing.departmentId,
        time: existing.appointmentTime,
        date: existing.appointmentDate,
        room: existing.room,
        floor: existing.floor,
        tokenNumber: existing.tokenNumber,
      } : undefined
    );

    const saved = await saveJourneyToDb(resetJourney);
    return res.json({
      success: true,
      message: 'Journey progress reset successfully. Appointments and medical records remain intact.',
      journey: saved,
    });
  } catch (error) {
    console.error('Reset journey error:', error);
    return res.status(500).json({ error: 'Failed to reset journey' });
  }
});

export default router;
