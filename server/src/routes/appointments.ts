import { Router, Request, Response } from 'express';
import { AppointmentStatus } from '@prisma/client';
import prisma from '../lib/prisma';
import { authenticateUser, isPatientOwner, AuthUser } from '../middleware/auth';
import { logAuditEvent } from '../services/auditService';

const router = Router();

export const STANDARD_TIME_SLOTS = [
  '09:00 AM',
  '09:30 AM',
  '10:00 AM',
  '10:30 AM',
  '11:00 AM',
  '11:30 AM',
  '12:00 PM',
  '02:00 PM',
  '02:30 PM',
  '03:00 PM',
  '03:30 PM',
  '04:00 PM',
  '04:30 PM',
  '05:00 PM',
];

function formatDisplayDate(dateStr: string): string {
  try {
    const today = new Date();
    const todayStr = today.toISOString().split('T')[0];
    const tomorrow = new Date(today);
    tomorrow.setDate(today.getDate() + 1);
    const tomorrowStr = tomorrow.toISOString().split('T')[0];

    if (dateStr === 'TODAY' || dateStr === todayStr) {
      return `Today, ${today.toLocaleDateString('en-IN', { month: 'short', day: 'numeric', year: 'numeric' })}`;
    }
    if (dateStr === 'TOMORROW' || dateStr === tomorrowStr) {
      return `Tomorrow, ${tomorrow.toLocaleDateString('en-IN', { month: 'short', day: 'numeric', year: 'numeric' })}`;
    }

    const d = new Date(dateStr);
    if (!isNaN(d.getTime())) {
      return d.toLocaleDateString('en-IN', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
    }
    return dateStr;
  } catch {
    return dateStr;
  }
}

export function isDoctorAuthorizedForAppointment(user: AuthUser, apt: { doctorId: string; doctorName: string }): boolean {
  if (user.role === 'admin') return true;
  if (user.role !== 'doctor') return false;

  const userDocId = (user.doctorId || '').trim().toLowerCase();
  const userName = (user.name || '').toLowerCase().replace(/^(dr\.|doctor)\s*/i, '').trim();
  const aptDocId = (apt.doctorId || '').trim().toLowerCase();
  const aptDocName = (apt.doctorName || '').toLowerCase().replace(/^(dr\.|doctor)\s*/i, '').trim();

  if (userDocId && aptDocId) {
    if (aptDocId === userDocId || aptDocId.startsWith(userDocId) || userDocId.startsWith(aptDocId)) {
      return true;
    }
  }
  if (userName && aptDocName) {
    if (userName === aptDocName || userName.includes(aptDocName) || aptDocName.includes(userName)) {
      return true;
    }
  }
  return false;
}

function serializeAppointment(a: any) {
  return {
    ...a,
    createdAt: a.createdAt instanceof Date ? a.createdAt.toISOString() : a.createdAt,
  };
}

// 1. GET /api/appointments
router.get('/', authenticateUser, async (req: Request, res: Response) => {
  try {
    const user = req.user!;
    const all = await prisma.appointments.findMany({ orderBy: { createdAt: 'desc' } });

    let scoped: any[] = [];
    if (user.role === 'admin') {
      scoped = all;
    } else if (user.role === 'doctor') {
      scoped = all.filter(a => isDoctorAuthorizedForAppointment(user, a));
    } else {
      scoped = all.filter(a =>
        isPatientOwner(user, a) ||
        isPatientOwner(user, a.patientId) ||
        (user.email && a.email && a.email.toLowerCase() === user.email.toLowerCase())
      );
    }

    const appointments = scoped.map(serializeAppointment);
    return res.json({ success: true, appointments, total: appointments.length });
  } catch (error) {
    console.error('Fetch appointments error:', error);
    return res.status(500).json({ error: 'Failed to retrieve appointments' });
  }
});

// 2. GET /api/appointments/slots
router.get('/slots', async (req: Request, res: Response) => {
  try {
    const doctorId = String(req.query.doctorId || '').trim();
    const date = String(req.query.date || '').trim();

    if (!doctorId || !date) {
      return res.status(400).json({ error: 'doctorId and date query parameters are required' });
    }

    const booked = await prisma.appointments.findMany({
      where: {
        doctorId,
        date,
        status: { not: 'Cancelled' },
      },
      select: { timeSlot: true, time: true },
    });

    const bookedSlotSet = new Set(booked.map(a => a.timeSlot || a.time));
    const slotsAvailability = STANDARD_TIME_SLOTS.map(slot => ({
      slot,
      available: !bookedSlotSet.has(slot),
      isBooked: bookedSlotSet.has(slot),
    }));

    return res.json({
      doctorId,
      date,
      totalSlots: STANDARD_TIME_SLOTS.length,
      availableSlotsCount: slotsAvailability.filter(s => s.available).length,
      slots: slotsAvailability,
    });
  } catch (error) {
    console.error('Fetch appointment slots error:', error);
    return res.status(500).json({ error: 'Failed to retrieve slot availability' });
  }
});

// 3. POST /api/appointments/book
router.post('/book', authenticateUser, async (req: Request, res: Response) => {
  try {
    const user = req.user!;
    const { phone, email, problem, departmentId, doctorId, date, timeSlot } = req.body;

    const patientName = user.role === 'patient' ? user.name : (req.body.patientName || user.name);
    if (!patientName || typeof patientName !== 'string' || patientName.trim().length < 2) {
      return res.status(400).json({ error: 'Please enter a valid full name (minimum 2 characters).' });
    }

    const cleanPhone = String(phone || '').replace(/[\s\-()]/g, '');
    const indianPhoneRegex = /^(?:\+91|91|0)?[6-9]\d{9}$/;
    if (!cleanPhone || !indianPhoneRegex.test(cleanPhone)) {
      return res.status(400).json({ error: 'Please enter a valid 10-digit Indian mobile number (starting with 6-9).' });
    }

    const patientEmail = user.role === 'patient' ? user.email : (email || user.email);
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!patientEmail || !emailRegex.test(String(patientEmail).trim())) {
      return res.status(400).json({ error: 'Please enter a valid email address.' });
    }

    if (!problem || typeof problem !== 'string' || problem.trim().length < 3) {
      return res.status(400).json({ error: 'Please describe the problem or reason for your visit.' });
    }

    const department = await prisma.departments.findFirst({
      where: {
        OR: [
          { id: String(departmentId || '') },
          { name: { equals: String(departmentId || ''), mode: 'insensitive' } },
        ],
      },
    });
    if (!department) {
      return res.status(400).json({ error: 'Please select a valid hospital department.' });
    }

    const doctor = await prisma.doctors.findFirst({
      where: {
        OR: [
          { id: String(doctorId || '') },
          { name: { equals: String(doctorId || ''), mode: 'insensitive' } },
        ],
      },
    });
    if (!doctor) {
      return res.status(400).json({ error: 'Please select a valid attending doctor.' });
    }

    if (!date) {
      return res.status(400).json({ error: 'Please select an appointment date.' });
    }
    const todayMidnight = new Date();
    todayMidnight.setHours(0, 0, 0, 0);
    const minAllowedDate = new Date(todayMidnight.getTime() - 24 * 60 * 60 * 1000);
    const selectedDate = new Date(date.includes('T') ? date : `${date}T00:00:00`);
    selectedDate.setHours(0, 0, 0, 0);
    if (isNaN(selectedDate.getTime()) || selectedDate < minAllowedDate) {
      return res.status(400).json({ error: 'Appointment date cannot be in the past. Please select today or a future date.' });
    }

    if (!timeSlot || !STANDARD_TIME_SLOTS.includes(timeSlot)) {
      return res.status(400).json({ error: `Please select a valid time slot (${STANDARD_TIME_SLOTS.join(', ')}).` });
    }

    const patientId = user.role === 'patient'
      ? (user.patientId || user.id || 'DEMO_PATIENT')
      : (req.body.patientId || `PAT-${Math.floor(1000 + Math.random() * 9000)}`);

    const appointmentId = `APP-2026-${Math.floor(10000 + Math.random() * 90000)}`;
    const tokenNumber = Math.floor(10 + Math.random() * 80);

    const created = await prisma.$transaction(async (tx) => {
      const existing = await tx.appointments.findUnique({
        where: {
          doctorId_date_timeSlot: {
            doctorId: doctor.id,
            date,
            timeSlot,
          },
        },
      });

      if (existing && existing.status !== 'Cancelled') {
        const conflictErr: any = new Error(`This time slot (${timeSlot}) has already been booked for ${doctor.name} on ${date}. Please select another time.`);
        conflictErr.code = 'SLOT_UNAVAILABLE';
        throw conflictErr;
      }

      // If a cancelled appointment holds the unique composite key, re-assign it cleanly
      if (existing && existing.status === 'Cancelled') {
        return tx.appointments.update({
          where: { id: existing.id },
          data: {
            patientId,
            patientName: patientName.trim(),
            phone: cleanPhone.startsWith('+91') ? cleanPhone : `+91 ${cleanPhone.slice(-10)}`,
            email: String(patientEmail).trim().toLowerCase(),
            problem: problem.trim(),
            department: department.id,
            departmentName: department.name,
            doctorName: doctor.name,
            displayDate: formatDisplayDate(date),
            time: timeSlot,
            type: 'Outpatient Consultation',
            status: 'Confirmed',
            floor: doctor.floor ?? department.floor ?? 3,
            room: doctor.room || department.room || 'Room 301',
            counter: department.counter || 'C1',
            tokenNumber,
            estimatedDelay: 0,
            notes: problem.trim(),
            createdAt: new Date(),
          },
        });
      }

      return tx.appointments.create({
        data: {
          id: appointmentId,
          patientId,
          patientName: patientName.trim(),
          phone: cleanPhone.startsWith('+91') ? cleanPhone : `+91 ${cleanPhone.slice(-10)}`,
          email: String(patientEmail).trim().toLowerCase(),
          problem: problem.trim(),
          department: department.id,
          departmentName: department.name,
          doctorId: doctor.id,
          doctorName: doctor.name,
          date,
          displayDate: formatDisplayDate(date),
          timeSlot,
          time: timeSlot,
          type: 'Outpatient Consultation',
          status: 'Confirmed',
          floor: doctor.floor ?? department.floor ?? 3,
          room: doctor.room || department.room || 'Room 301',
          counter: department.counter || 'C1',
          tokenNumber,
          estimatedDelay: 0,
          notes: problem.trim(),
        },
      });
    });

    await logAuditEvent({
      userId: user.id,
      userName: user.name,
      userRole: user.role,
      action: 'APPOINTMENT_BOOKED',
      patientId,
      details: `Booked ${created.id} with ${doctor.name} on ${date} at ${timeSlot}`,
    });

    return res.status(201).json({
      success: true,
      message: 'Appointment booked successfully',
      appointment: serializeAppointment(created),
    });
  } catch (error: any) {
    if (error.code === 'SLOT_UNAVAILABLE' || error.code === 'P2002') {
      return res.status(409).json({
        error: error.code === 'SLOT_UNAVAILABLE'
          ? error.message
          : 'This time slot has already been booked for this doctor and date. Please select another time.',
        code: 'SLOT_UNAVAILABLE',
      });
    }
    console.error('Appointment booking error:', error);
    return res.status(500).json({ error: 'An unexpected error occurred while booking the appointment.' });
  }
});

// 4. POST /api/appointments/:id/cancel
router.post('/:id/cancel', authenticateUser, async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const user = req.user!;
    const apt = await prisma.appointments.findUnique({ where: { id } });

    if (!apt) {
      return res.status(404).json({ error: 'Appointment not found' });
    }

    if (user.role === 'patient') {
      const isOwner = isPatientOwner(user, apt) || isPatientOwner(user, apt.patientId) || (user.email && apt.email && user.email.toLowerCase() === apt.email.toLowerCase());
      if (!isOwner) {
        return res.status(403).json({ error: 'Access denied: You can only cancel your own appointments.' });
      }
    } else if (user.role === 'doctor') {
      if (!isDoctorAuthorizedForAppointment(user, apt)) {
        return res.status(403).json({ error: 'Access denied: Doctors can only cancel appointments scheduled with them.' });
      }
    }

    const updated = await prisma.appointments.update({
      where: { id },
      data: { status: 'Cancelled' },
    });

    await logAuditEvent({
      userId: user.id,
      userName: user.name,
      userRole: user.role,
      action: 'APPOINTMENT_CANCELLED',
      patientId: apt.patientId,
      details: `Cancelled appointment ${id} (${apt.doctorName}, ${apt.date} ${apt.timeSlot})`,
    });

    return res.json({
      success: true,
      message: 'Appointment cancelled successfully. The time slot is now available for other patients.',
      appointment: serializeAppointment(updated),
    });
  } catch (error) {
    console.error('Cancel appointment error:', error);
    return res.status(500).json({ error: 'Failed to cancel appointment' });
  }
});

// 5. GET /api/appointments/:id
router.get('/:id', authenticateUser, async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const user = req.user!;
    const apt = await prisma.appointments.findUnique({ where: { id } });

    if (!apt) {
      return res.status(404).json({ error: 'Appointment not found' });
    }

    if (user.role === 'doctor') {
      if (!isDoctorAuthorizedForAppointment(user, apt)) {
        return res.status(403).json({ error: "Access denied: You are not authorized to view another doctor's appointment." });
      }
    } else if (user.role === 'patient') {
      const isOwner = isPatientOwner(user, apt) || isPatientOwner(user, apt.patientId) || (user.email && apt.email && user.email.toLowerCase() === apt.email.toLowerCase());
      if (!isOwner) {
        return res.status(403).json({ error: 'Access denied: You are only authorized to view your own appointments.' });
      }
    }

    return res.json({ success: true, appointment: serializeAppointment(apt) });
  } catch (error) {
    console.error('Get appointment error:', error);
    return res.status(500).json({ error: 'Failed to retrieve appointment' });
  }
});

// 6. PATCH & POST /api/appointments/:id/status
const handleStatusUpdate = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const { status } = req.body;
    const user = req.user!;
    const apt = await prisma.appointments.findUnique({ where: { id } });

    if (!apt) {
      return res.status(404).json({ error: 'Appointment not found' });
    }

    const validStatuses: AppointmentStatus[] = ['Confirmed', 'Pending', 'Completed', 'Cancelled'];
    if (!status || !validStatuses.includes(status as AppointmentStatus)) {
      return res.status(400).json({ error: `Invalid status '${status}'. Allowed: ${validStatuses.join(', ')}` });
    }

    if (user.role === 'doctor') {
      if (!isDoctorAuthorizedForAppointment(user, apt)) {
        return res.status(403).json({ error: 'Access denied: Doctors can only update their own assigned appointments.' });
      }
    } else if (user.role === 'patient') {
      const isOwner = isPatientOwner(user, apt) || isPatientOwner(user, apt.patientId) || (user.email && apt.email && user.email.toLowerCase() === apt.email.toLowerCase());
      if (!isOwner) {
        return res.status(403).json({ error: 'Access denied: Patients can only update their own appointments.' });
      }
      if (status !== 'Cancelled') {
        return res.status(403).json({ error: 'Access denied: Patients are only permitted to cancel appointments.' });
      }
    }

    const updated = await prisma.appointments.update({
      where: { id },
      data: { status: status as AppointmentStatus },
    });

    await logAuditEvent({
      userId: user.id,
      userName: user.name,
      userRole: user.role,
      action: 'APPOINTMENT_STATUS_UPDATED',
      patientId: apt.patientId,
      details: `Updated appointment ${id} status to ${status}`,
    });

    return res.json({
      success: true,
      message: `Appointment status updated to ${status}`,
      appointment: serializeAppointment(updated),
    });
  } catch (error) {
    console.error('Update appointment status error:', error);
    return res.status(500).json({ error: 'Failed to update appointment status' });
  }
};

router.patch('/:id/status', authenticateUser, handleStatusUpdate);
router.post('/:id/status', authenticateUser, handleStatusUpdate);

export default router;
