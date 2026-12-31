import { QueuePriority as PrismaQueuePriority, QueueStatus as PrismaQueueStatus, DoctorDutyStatus } from '@prisma/client';
import prisma from '../lib/prisma';

export type QueueStatus =
  | 'WAITING'
  | 'CALLED'
  | 'IN_CONSULTATION'
  | 'COMPLETED'
  | 'SKIPPED'
  | 'CANCELLED'
  | 'NO_SHOW';

export type QueuePriority = 'NORMAL' | 'PRIORITY' | 'EMERGENCY';
export type DoctorStatus = 'AVAILABLE' | 'WITH_PATIENT' | 'ON_BREAK' | 'OFFLINE' | 'OFF_DUTY';

export interface QueueEntry {
  id: string;
  tokenNumber: string;
  tokenSeq: number;
  patientId: string;
  patientName: string;
  patientAge?: number;
  patientGender?: string;
  patientPhone?: string;
  appointmentId?: string;
  doctorId: string;
  doctorName: string;
  departmentId: string;
  departmentName: string;
  roomNumber: string;
  floor: number;
  counter?: string;
  queueDate: string;
  status: QueueStatus;
  priority: QueuePriority;
  checkedInAt: string;
  calledAt?: string;
  consultationStartedAt?: string;
  completedAt?: string;
  createdAt: string;
  updatedAt: string;
  notes?: string;
  estimatedWaitMinutes?: number;
  peopleAhead?: number;
}

export interface DoctorAvailabilityRecord {
  doctorId: string;
  doctorName: string;
  departmentId: string;
  departmentName: string;
  roomNumber: string;
  floor: number;
  status: DoctorStatus;
  currentQueueEntryId?: string | null;
  currentTokenNumber?: string | null;
  currentPatientName?: string | null;
  avgConsultationMinutes: number;
  updatedAt: string;
}

export interface QueueDepartmentStats {
  departmentId: string;
  departmentName: string;
  waitingCount: number;
  inConsultationCount: number;
  completedTodayCount: number;
  currentToken: string | null;
  avgWaitTimeMinutes: number;
  activeDoctorsCount: number;
}

// Realtime listeners (WebSocket & SSE connections)
type RealtimeListener = (event: { type: string; payload: any; timestamp: string }) => void;
const realtimeListeners = new Set<RealtimeListener>();

export function registerRealtimeListener(listener: RealtimeListener): () => void {
  realtimeListeners.add(listener);
  return () => {
    realtimeListeners.delete(listener);
  };
}

export function broadcastQueueEvent(type: string, payload: any) {
  const event = {
    type,
    payload,
    timestamp: new Date().toISOString(),
  };
  for (const listener of realtimeListeners) {
    try {
      listener(event);
    } catch (err) {
      console.error('Error in realtime queue listener:', err);
    }
  }
}

function toDbDoctorStatus(status: DoctorStatus): DoctorDutyStatus {
  if (status === 'OFFLINE' || status === 'OFF_DUTY') return 'OFF_DUTY';
  return status as DoctorDutyStatus;
}

function fromDbDoctorStatus(status: DoctorDutyStatus): DoctorStatus {
  return status === 'OFF_DUTY' ? 'OFFLINE' : status;
}

function mapDbEntry(row: any): QueueEntry {
  return {
    id: row.id,
    tokenNumber: row.tokenNumber,
    tokenSeq: row.tokenSeq,
    patientId: row.patientId,
    patientName: row.patientName,
    patientAge: row.patientAge ?? undefined,
    patientGender: row.patientGender ?? undefined,
    patientPhone: row.patientPhone ?? undefined,
    appointmentId: row.appointmentId ?? undefined,
    doctorId: row.doctorId,
    doctorName: row.doctorName,
    departmentId: row.departmentId,
    departmentName: row.departmentName,
    roomNumber: row.roomNumber,
    floor: row.floor,
    counter: row.counter,
    queueDate: row.queueDate,
    status: row.status as QueueStatus,
    priority: row.priority as QueuePriority,
    checkedInAt: row.checkedInAt instanceof Date ? row.checkedInAt.toISOString() : row.checkedInAt,
    calledAt: row.calledAt ? new Date(row.calledAt).toISOString() : undefined,
    consultationStartedAt: row.consultationStartedAt ? new Date(row.consultationStartedAt).toISOString() : undefined,
    completedAt: row.completedAt ? new Date(row.completedAt).toISOString() : undefined,
    createdAt: row.createdAt instanceof Date ? row.createdAt.toISOString() : row.createdAt,
    updatedAt: row.updatedAt instanceof Date ? row.updatedAt.toISOString() : row.updatedAt,
    notes: row.notes ?? undefined,
    estimatedWaitMinutes: row.estimatedWaitMinutes ?? 0,
    peopleAhead: row.peopleAhead ?? 0,
  };
}

function mapDbAvailability(row: any): DoctorAvailabilityRecord {
  return {
    doctorId: row.doctorId,
    doctorName: row.doctorName,
    departmentId: row.departmentId,
    departmentName: row.departmentName,
    roomNumber: row.roomNumber,
    floor: row.floor,
    status: fromDbDoctorStatus(row.status),
    currentQueueEntryId: row.currentQueueEntryId ?? null,
    currentTokenNumber: row.currentTokenNumber ?? null,
    currentPatientName: row.currentPatientName ?? null,
    avgConsultationMinutes: row.avgConsultationMinutes ?? 12,
    updatedAt: row.updatedAt instanceof Date ? row.updatedAt.toISOString() : row.updatedAt,
  };
}

function getDepartmentPrefix(deptId: string): string {
  const map: Record<string, string> = {
    cardiology: 'CARD',
    orthopedics: 'ORTH',
    general_medicine: 'GEN',
    neurology: 'NEUR',
    radiology: 'RAD',
    pathology: 'PATH',
    pediatrics: 'PED',
    emergency: 'EMRG',
    dermatology: 'DERM',
    ent: 'ENT',
    oncology: 'ONCO',
    gynecology: 'GYN',
  };
  return map[deptId.toLowerCase()] || deptId.slice(0, 4).toUpperCase();
}

function getPriorityRank(p: QueuePriority): number {
  if (p === 'EMERGENCY') return 1;
  if (p === 'PRIORITY') return 2;
  return 3;
}

export function sortWaitingQueue(entries: QueueEntry[]): QueueEntry[] {
  return [...entries].sort((a, b) => {
    const rankA = getPriorityRank(a.priority);
    const rankB = getPriorityRank(b.priority);
    if (rankA !== rankB) return rankA - rankB;
    return new Date(a.checkedInAt).getTime() - new Date(b.checkedInAt).getTime();
  });
}

export async function calculateQueueMetrics(entry: QueueEntry): Promise<{
  peopleAhead: number;
  estimatedWaitMinutes: number;
  currentServingToken: string | null;
}> {
  const [doctorAvail, sameDayEntries] = await Promise.all([
    prisma.doctor_availability.findUnique({ where: { doctorId: entry.doctorId } }),
    prisma.queue_entries.findMany({
      where: {
        queueDate: entry.queueDate,
        OR: [
          { doctorId: entry.doctorId },
          { departmentId: entry.departmentId },
        ],
      },
    }),
  ]);

  const avgMins = doctorAvail?.avgConsultationMinutes || 12;
  const waitingEntries = sameDayEntries.filter(q => q.status === 'WAITING').map(mapDbEntry);
  const sorted = sortWaitingQueue(waitingEntries);
  const indexInLine = sorted.findIndex(s => s.id === entry.id);
  const peopleAhead = indexInLine >= 0 ? indexInLine : 0;

  const activeServing = sameDayEntries.find(q => q.status === 'CALLED' || q.status === 'IN_CONSULTATION');
  let waitMins = peopleAhead * avgMins;
  if (activeServing) {
    waitMins += Math.round(avgMins / 2);
  }
  if (waitMins < 5 && entry.status === 'WAITING') {
    waitMins = 5;
  }

  return {
    peopleAhead,
    estimatedWaitMinutes: waitMins,
    currentServingToken: activeServing?.tokenNumber || doctorAvail?.currentTokenNumber || null,
  };
}

export interface CheckInParams {
  patientId: string;
  patientName: string;
  patientAge?: number;
  patientGender?: string;
  patientPhone?: string;
  appointmentId?: string;
  doctorId: string;
  doctorName?: string;
  departmentId: string;
  departmentName?: string;
  roomNumber?: string;
  floor?: number;
  counter?: string;
  priority?: QueuePriority;
  notes?: string;
}

export async function checkInPatient(params: CheckInParams): Promise<{ success: boolean; entry?: QueueEntry; error?: string }> {
  const todayStr = new Date().toISOString().split('T')[0];

  try {
    // 1. Prevent duplicate active check-in for the same appointment
    if (params.appointmentId) {
      const existing = await prisma.queue_entries.findUnique({
        where: { appointmentId: params.appointmentId },
      });
      if (existing) {
        const mapped = mapDbEntry(existing);
        const metrics = await calculateQueueMetrics(mapped);
        return {
          success: true,
          entry: {
            ...mapped,
            peopleAhead: metrics.peopleAhead,
            estimatedWaitMinutes: metrics.estimatedWaitMinutes,
          },
        };
      }
    }

    // 2. Resolve doctor & department from PostgreSQL
    const doc = await prisma.doctors.findFirst({
      where: {
        OR: [
          { id: params.doctorId },
          ...(params.doctorName ? [{ name: { equals: params.doctorName, mode: 'insensitive' as const } }] : []),
        ],
      },
    });
    if (!doc) {
      return { success: false, error: `Doctor '${params.doctorId}' not found.` };
    }

    const deptId = params.departmentId || doc.department;
    let deptObj = await prisma.departments.findFirst({
      where: {
        OR: [
          { id: deptId },
          ...(params.departmentName ? [{ name: { equals: params.departmentName, mode: 'insensitive' as const } }] : []),
        ],
      },
    });
    if (!deptObj) {
      deptObj = await prisma.departments.findUnique({ where: { id: doc.department } });
    }
    if (!deptObj) {
      return { success: false, error: `Department '${deptId}' not found.` };
    }

    // Ensure appointmentId FK exists if provided
    let validAppointmentId: string | null = null;
    if (params.appointmentId) {
      const aptExists = await prisma.appointments.findUnique({
        where: { id: params.appointmentId },
        select: { id: true },
      });
      validAppointmentId = aptExists ? aptExists.id : null;
    }

    const now = new Date();
    const created = await prisma.$transaction(async (tx) => {
      const agg = await tx.queue_entries.aggregate({
        where: {
          departmentId: deptObj!.id,
          queueDate: todayStr,
        },
        _max: { tokenSeq: true },
      });
      const tokenSeq = (agg._max.tokenSeq || 0) + 1;
      const prefix = getDepartmentPrefix(deptObj!.id);
      const tokenNumber = `${prefix}-${String(tokenSeq).padStart(3, '0')}`;

      return tx.queue_entries.create({
        data: {
          id: `QE-${Date.now().toString().slice(-6)}-${Math.floor(100 + Math.random() * 900)}`,
          tokenNumber,
          tokenSeq,
          patientId: params.patientId,
          patientName: params.patientName,
          patientAge: params.patientAge ?? null,
          patientGender: params.patientGender ?? null,
          patientPhone: params.patientPhone ?? null,
          appointmentId: validAppointmentId,
          doctorId: doc.id,
          doctorName: doc.name,
          departmentId: deptObj!.id,
          departmentName: deptObj!.name,
          roomNumber: doc.room || deptObj!.room || params.roomNumber || 'Room 301',
          floor: doc.floor ?? deptObj!.floor ?? params.floor ?? 3,
          counter: deptObj!.counter || params.counter || 'C1',
          queueDate: todayStr,
          status: 'WAITING',
          priority: (params.priority || 'NORMAL') as PrismaQueuePriority,
          notes: params.notes || '',
          peopleAhead: 0,
          estimatedWaitMinutes: 0,
          checkedInAt: now,
          createdAt: now,
          updatedAt: now,
        },
      });
    });

    const mapped = mapDbEntry(created);
    const metrics = await calculateQueueMetrics(mapped);
    mapped.peopleAhead = metrics.peopleAhead;
    mapped.estimatedWaitMinutes = metrics.estimatedWaitMinutes;

    broadcastQueueEvent('QUEUE_CHECKED_IN', {
      entry: mapped,
      departmentId: mapped.departmentId,
      doctorId: mapped.doctorId,
    });

    return { success: true, entry: mapped };
  } catch (err: any) {
    console.error('PostgreSQL checkInPatient error:', err);
    return { success: false, error: err?.message || 'Failed to check in patient' };
  }
}

export async function getPatientQueueEntries(patientId: string): Promise<QueueEntry[]> {
  const rows = await prisma.queue_entries.findMany({
    where: { patientId },
    orderBy: { createdAt: 'desc' },
  });
  const mapped = rows.map(mapDbEntry);
  return Promise.all(
    mapped.map(async (q) => {
      const metrics = await calculateQueueMetrics(q);
      return {
        ...q,
        peopleAhead: metrics.peopleAhead,
        estimatedWaitMinutes: metrics.estimatedWaitMinutes,
      };
    })
  );
}

export async function getDoctorQueue(doctorId: string, dateStr?: string) {
  const targetDate = dateStr || new Date().toISOString().split('T')[0];
  const [entriesRows, availRow] = await Promise.all([
    prisma.queue_entries.findMany({
      where: {
        doctorId: { equals: doctorId, mode: 'insensitive' },
        queueDate: targetDate,
      },
      orderBy: { checkedInAt: 'asc' },
    }),
    prisma.doctor_availability.findFirst({
      where: { doctorId: { equals: doctorId, mode: 'insensitive' } },
    }),
  ]);

  const entries = entriesRows.map(mapDbEntry);
  const currentlyServing = entries.find(q => q.status === 'CALLED' || q.status === 'IN_CONSULTATION') || null;
  const waitingPatients = sortWaitingQueue(entries.filter(q => q.status === 'WAITING'));
  const completedToday = entries.filter(q => q.status === 'COMPLETED');
  const skippedOrNoShow = entries.filter(q => q.status === 'SKIPPED' || q.status === 'NO_SHOW');

  const availability: DoctorAvailabilityRecord = availRow
    ? mapDbAvailability(availRow)
    : {
        doctorId,
        doctorName: currentlyServing?.doctorName || 'Doctor',
        departmentId: currentlyServing?.departmentId || 'general_medicine',
        departmentName: currentlyServing?.departmentName || 'General Medicine',
        roomNumber: currentlyServing?.roomNumber || 'Room 301',
        floor: currentlyServing?.floor || 3,
        status: currentlyServing ? 'WITH_PATIENT' : 'AVAILABLE',
        avgConsultationMinutes: 12,
        updatedAt: new Date().toISOString(),
      };

  return {
    doctorId,
    date: targetDate,
    availability,
    currentlyServing,
    waitingPatients,
    waitingCount: waitingPatients.length,
    completedCount: completedToday.length,
    skippedCount: skippedOrNoShow.length,
    allEntries: entries,
  };
}

export async function callNextPatient(doctorId: string): Promise<{ success: boolean; entry?: QueueEntry; error?: string }> {
  const todayStr = new Date().toISOString().split('T')[0];
  const now = new Date();

  const result = await prisma.$transaction(async (tx) => {
    const activeServing = await tx.queue_entries.findFirst({
      where: {
        doctorId,
        queueDate: todayStr,
        status: { in: ['CALLED', 'IN_CONSULTATION'] },
      },
    });

    if (activeServing) {
      await tx.queue_entries.update({
        where: { id: activeServing.id },
        data: { status: 'COMPLETED', completedAt: now, updatedAt: now },
      });
    }

    const waitingRows = await tx.queue_entries.findMany({
      where: {
        doctorId,
        queueDate: todayStr,
        status: 'WAITING',
      },
    });

    const waiting = sortWaitingQueue(waitingRows.map(mapDbEntry));
    if (waiting.length === 0) {
      await tx.doctor_availability.updateMany({
        where: { doctorId },
        data: {
          status: 'AVAILABLE',
          currentQueueEntryId: null,
          currentTokenNumber: null,
          currentPatientName: null,
          updatedAt: now,
        },
      });
      return null;
    }

    const next = waiting[0];
    const updated = await tx.queue_entries.update({
      where: { id: next.id },
      data: {
        status: 'CALLED',
        calledAt: now,
        updatedAt: now,
      },
    });

    await tx.doctor_availability.updateMany({
      where: { doctorId },
      data: {
        status: 'WITH_PATIENT',
        currentQueueEntryId: updated.id,
        currentTokenNumber: updated.tokenNumber,
        currentPatientName: updated.patientName,
        updatedAt: now,
      },
    });

    return mapDbEntry(updated);
  });

  if (!result) {
    return { success: false, error: 'No patients currently waiting in line for this doctor.' };
  }

  broadcastQueueEvent('PATIENT_CALLED', {
    entry: result,
    doctorId,
    tokenNumber: result.tokenNumber,
    patientId: result.patientId,
    patientName: result.patientName,
    roomNumber: result.roomNumber,
    departmentName: result.departmentName,
  });

  return { success: true, entry: result };
}

export async function getQueueEntryById(entryId: string): Promise<QueueEntry | undefined> {
  const row = await prisma.queue_entries.findUnique({ where: { id: entryId } });
  return row ? mapDbEntry(row) : undefined;
}

export async function updateQueueEntryStatus(
  entryId: string,
  newStatus: QueueStatus,
  _actingUserId: string,
  _actingRole: string
): Promise<{ success: boolean; entry?: QueueEntry; error?: string }> {
  const existing = await prisma.queue_entries.findUnique({ where: { id: entryId } });
  if (!existing) {
    return { success: false, error: 'Queue entry not found' };
  }

  const current = existing.status as QueueStatus;
  const validTransitions: Record<QueueStatus, QueueStatus[]> = {
    WAITING: ['CALLED', 'SKIPPED', 'NO_SHOW', 'CANCELLED'],
    CALLED: ['IN_CONSULTATION', 'WAITING', 'SKIPPED', 'NO_SHOW', 'CANCELLED'],
    IN_CONSULTATION: ['COMPLETED', 'CANCELLED'],
    COMPLETED: [],
    SKIPPED: ['WAITING', 'CANCELLED'],
    NO_SHOW: ['WAITING', 'CANCELLED'],
    CANCELLED: [],
  };

  if (!validTransitions[current]?.includes(newStatus)) {
    return { success: false, error: `Invalid status transition from ${current} to ${newStatus}.` };
  }

  const now = new Date();
  const data: any = { status: newStatus as PrismaQueueStatus, updatedAt: now };
  if (newStatus === 'CALLED') data.calledAt = now;
  if (newStatus === 'IN_CONSULTATION') data.consultationStartedAt = now;
  if (newStatus === 'COMPLETED') data.completedAt = now;

  const updated = await prisma.$transaction(async (tx) => {
    const row = await tx.queue_entries.update({ where: { id: entryId }, data });

    if (newStatus === 'CALLED' || newStatus === 'IN_CONSULTATION') {
      await tx.doctor_availability.updateMany({
        where: { doctorId: existing.doctorId },
        data: {
          status: 'WITH_PATIENT',
          currentQueueEntryId: row.id,
          currentTokenNumber: row.tokenNumber,
          currentPatientName: row.patientName,
          updatedAt: now,
        },
      });
    } else if (['COMPLETED', 'SKIPPED', 'NO_SHOW', 'CANCELLED'].includes(newStatus)) {
      await tx.doctor_availability.updateMany({
        where: { doctorId: existing.doctorId, currentQueueEntryId: row.id },
        data: {
          status: 'AVAILABLE',
          currentQueueEntryId: null,
          currentTokenNumber: null,
          currentPatientName: null,
          updatedAt: now,
        },
      });
    }

    return mapDbEntry(row);
  });

  broadcastQueueEvent('QUEUE_STATUS_CHANGED', {
    entry: updated,
    oldStatus: current,
    newStatus,
    doctorId: updated.doctorId,
    departmentId: updated.departmentId,
  });

  return { success: true, entry: updated };
}

export async function updateQueueEntryPriority(
  entryId: string,
  priority: QueuePriority
): Promise<{ success: boolean; entry?: QueueEntry; error?: string }> {
  const existing = await prisma.queue_entries.findUnique({ where: { id: entryId } });
  if (!existing) {
    return { success: false, error: 'Queue entry not found' };
  }

  const updated = await prisma.queue_entries.update({
    where: { id: entryId },
    data: { priority: priority as PrismaQueuePriority, updatedAt: new Date() },
  });

  const mapped = mapDbEntry(updated);
  broadcastQueueEvent('PRIORITY_UPDATED', {
    entry: mapped,
    priority,
    doctorId: mapped.doctorId,
    departmentId: mapped.departmentId,
  });

  return { success: true, entry: mapped };
}

export async function updateDoctorStatus(
  doctorId: string,
  status: DoctorStatus
): Promise<{ success: boolean; availability?: DoctorAvailabilityRecord; error?: string }> {
  const dbStatus = toDbDoctorStatus(status);
  const now = new Date();

  const existing = await prisma.doctor_availability.findUnique({ where: { doctorId } });
  let saved;
  if (existing) {
    saved = await prisma.doctor_availability.update({
      where: { doctorId },
      data: { status: dbStatus, updatedAt: now },
    });
  } else {
    const doc = await prisma.doctors.findUnique({ where: { id: doctorId } });
    if (!doc) return { success: false, error: 'Doctor not found' };
    const dept = await prisma.departments.findUnique({ where: { id: doc.department } });
    saved = await prisma.doctor_availability.create({
      data: {
        doctorId: doc.id,
        doctorName: doc.name,
        departmentId: doc.department,
        departmentName: dept?.name || doc.department,
        roomNumber: doc.room,
        floor: doc.floor ?? 3,
        status: dbStatus,
        avgConsultationMinutes: 12,
        updatedAt: now,
      },
    });
  }

  const mapped = mapDbAvailability(saved);
  broadcastQueueEvent('DOCTOR_STATUS_CHANGED', {
    doctorId,
    status: mapped.status,
    availability: mapped,
  });

  return { success: true, availability: mapped };
}

export async function getDepartmentQueueOverview(departmentId: string): Promise<QueueDepartmentStats> {
  const todayStr = new Date().toISOString().split('T')[0];
  const [deptEntries, deptObj, availRows] = await Promise.all([
    prisma.queue_entries.findMany({
      where: {
        departmentId: { equals: departmentId, mode: 'insensitive' },
        queueDate: todayStr,
      },
    }),
    prisma.departments.findUnique({ where: { id: departmentId } }),
    prisma.doctor_availability.findMany({
      where: { departmentId: { equals: departmentId, mode: 'insensitive' } },
    }),
  ]);

  const waiting = deptEntries.filter(q => q.status === 'WAITING');
  const inConsult = deptEntries.filter(q => q.status === 'CALLED' || q.status === 'IN_CONSULTATION');
  const completed = deptEntries.filter(q => q.status === 'COMPLETED');
  const activeDocs = availRows.filter(d => d.status !== 'OFF_DUTY');

  return {
    departmentId,
    departmentName: deptObj?.name || departmentId,
    waitingCount: waiting.length,
    inConsultationCount: inConsult.length,
    completedTodayCount: completed.length,
    currentToken: inConsult[0]?.tokenNumber || null,
    avgWaitTimeMinutes: waiting.length * 10,
    activeDoctorsCount: activeDocs.length,
  };
}

export async function getAdminQueueOverview() {
  const todayStr = new Date().toISOString().split('T')[0];
  const [departments, todayEntries, availRows] = await Promise.all([
    prisma.departments.findMany({ orderBy: { name: 'asc' } }),
    prisma.queue_entries.findMany({
      where: { queueDate: todayStr },
      orderBy: { createdAt: 'desc' },
    }),
    prisma.doctor_availability.findMany({ orderBy: { doctorName: 'asc' } }),
  ]);

  const totalWaiting = todayEntries.filter(q => q.status === 'WAITING').length;
  const totalInConsultation = todayEntries.filter(q => q.status === 'CALLED' || q.status === 'IN_CONSULTATION').length;
  const totalCompleted = todayEntries.filter(q => q.status === 'COMPLETED').length;
  const totalSkippedNoShow = todayEntries.filter(q => q.status === 'SKIPPED' || q.status === 'NO_SHOW').length;

  const departmentBreakdown = departments.map(d => {
    const deptEntries = todayEntries.filter(q => q.departmentId.toLowerCase() === d.id.toLowerCase());
    const waiting = deptEntries.filter(q => q.status === 'WAITING').length;
    const inConsult = deptEntries.filter(q => q.status === 'CALLED' || q.status === 'IN_CONSULTATION').length;
    const completed = deptEntries.filter(q => q.status === 'COMPLETED').length;
    const activeDocList = availRows.filter(doc => doc.departmentId.toLowerCase() === d.id.toLowerCase() && doc.status !== 'OFF_DUTY');

    return {
      departmentId: d.id,
      departmentName: d.name,
      room: d.room,
      floor: d.floor,
      waiting,
      inConsult,
      completed,
      activeDoctors: activeDocList.length,
      estimatedWait: waiting * 12,
    };
  });

  const activeDoctors = availRows.map(d => ({
    ...mapDbAvailability(d),
    activeQueueCount: todayEntries.filter(q => q.doctorId === d.doctorId && q.status === 'WAITING').length,
  }));

  return {
    date: todayStr,
    summary: {
      totalWaiting,
      totalInConsultation,
      totalCompleted,
      totalSkippedNoShow,
      activeDoctorsCount: activeDoctors.filter(d => d.status !== 'OFFLINE' && d.status !== 'OFF_DUTY').length,
      avgConsultationDuration: 12,
    },
    departments: departmentBreakdown,
    doctors: activeDoctors,
    recentActivity: todayEntries.slice(0, 15).map(mapDbEntry),
  };
}
