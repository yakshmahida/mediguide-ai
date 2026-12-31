import { Router, Request, Response } from 'express';
import prisma from '../lib/prisma';
import { authenticateUser, isPatientOwner, requireRole } from '../middleware/auth';
import { search_all } from '../agent/hospitalTools';
import { logAuditEvent } from '../services/auditService';

const router = Router();

// GET /api/hospital/departments
router.get('/departments', async (_req: Request, res: Response) => {
  try {
    const departments = await prisma.departments.findMany({ orderBy: { name: 'asc' } });
    return res.json({ departments, total: departments.length });
  } catch (error) {
    console.error('Fetch departments error:', error);
    return res.status(500).json({ error: 'Failed to fetch departments' });
  }
});

// GET /api/hospital/departments/:id
router.get('/departments/:id', async (req: Request, res: Response) => {
  try {
    const dept = await prisma.departments.findUnique({ where: { id: req.params.id } });
    if (!dept) return res.status(404).json({ error: 'Department not found' });
    const deptDoctors = await prisma.doctors.findMany({ where: { department: req.params.id } });
    return res.json({ department: dept, doctors: deptDoctors });
  } catch (error) {
    console.error('Fetch department detail error:', error);
    return res.status(500).json({ error: 'Failed to fetch department' });
  }
});

// GET /api/hospital/doctors
router.get('/doctors', async (_req: Request, res: Response) => {
  try {
    const doctors = await prisma.doctors.findMany({
      include: { doctor_availability: true },
      orderBy: { name: 'asc' },
    });
    return res.json({ doctors, total: doctors.length });
  } catch (error) {
    console.error('Fetch doctors error:', error);
    return res.status(500).json({ error: 'Failed to fetch doctors' });
  }
});

// GET /api/hospital/doctors/:id
router.get('/doctors/:id', async (req: Request, res: Response) => {
  try {
    const doctor = await prisma.doctors.findUnique({
      where: { id: req.params.id },
      include: { doctor_availability: true },
    });
    if (!doctor) return res.status(404).json({ error: 'Doctor not found' });
    return res.json({ doctor });
  } catch (error) {
    console.error('Fetch doctor detail error:', error);
    return res.status(500).json({ error: 'Failed to fetch doctor' });
  }
});

// PATCH /api/hospital/doctors/:id/schedule — Doctor updates own schedule (or Admin)
router.patch('/doctors/:id/schedule', authenticateUser, requireRole(['doctor', 'admin']), async (req: Request, res: Response) => {
  try {
    const user = req.user!;
    const doctorId = req.params.id;
    if (user.role === 'doctor' && user.doctorId !== doctorId) {
      return res.status(403).json({ error: 'Access denied: Doctors can only update their own schedule.' });
    }

    const { availableDays, slots } = req.body;
    const data: Record<string, any> = {};
    if (Array.isArray(availableDays)) data.availableDays = availableDays.map(String);
    if (Array.isArray(slots)) data.slots = slots.map(String);
    if (Object.keys(data).length === 0) {
      return res.status(400).json({ error: 'Provide availableDays and/or slots arrays.' });
    }

    const updated = await prisma.doctors.update({
      where: { id: doctorId },
      data,
    });

    await logAuditEvent({
      userId: user.id,
      userName: user.name,
      userRole: user.role,
      action: 'DOCTOR_SCHEDULE_UPDATED',
      patientId: 'SYSTEM',
      details: `Updated schedule for ${updated.name} (${doctorId})`,
    });

    return res.json({ success: true, doctor: updated });
  } catch (err: any) {
    if (err.code === 'P2025') return res.status(404).json({ error: 'Doctor not found' });
    console.error('Update doctor schedule error:', err);
    return res.status(500).json({ error: 'Failed to update doctor schedule' });
  }
});

// GET /api/hospital/services
router.get('/services', async (_req: Request, res: Response) => {
  try {
    const services = await prisma.hospital_services.findMany({ orderBy: { name: 'asc' } });
    return res.json({ services, total: services.length });
  } catch (error) {
    console.error('Fetch services error:', error);
    return res.status(500).json({ error: 'Failed to fetch services' });
  }
});

// GET /api/hospital/services/:id
router.get('/services/:id', async (req: Request, res: Response) => {
  try {
    const svc = await prisma.hospital_services.findUnique({ where: { id: req.params.id } });
    if (!svc) return res.status(404).json({ error: 'Service not found' });
    return res.json({ service: svc });
  } catch (error) {
    console.error('Fetch service detail error:', error);
    return res.status(500).json({ error: 'Failed to fetch service' });
  }
});

// GET /api/hospital/routes — Navigation routes from PostgreSQL
router.get('/routes', async (_req: Request, res: Response) => {
  try {
    const routes = await prisma.navigation_routes.findMany();
    return res.json({ routes, total: routes.length });
  } catch (error) {
    console.error('Fetch navigation routes error:', error);
    return res.status(500).json({ error: 'Failed to fetch navigation routes' });
  }
});

// GET /api/hospital/appointments — Legacy alias backed by PostgreSQL (Strict Auth)
router.get('/appointments', authenticateUser, async (req: Request, res: Response) => {
  try {
    const user = req.user!;
    const allAppointments = await prisma.appointments.findMany({ orderBy: { createdAt: 'desc' } });

    const userAppointments = allAppointments.filter((apt) =>
      user.role === 'admin' ||
      (user.role === 'doctor' && (apt.doctorId === user.doctorId || apt.doctorName === user.name)) ||
      isPatientOwner(user, apt)
    );

    return res.json({ appointments: userAppointments, total: userAppointments.length });
  } catch (error) {
    console.error('Fetch legacy appointments error:', error);
    return res.status(500).json({ error: 'Failed to fetch appointments' });
  }
});

// GET /api/hospital/queue — Live department queue summary from PostgreSQL
router.get('/queue', async (_req: Request, res: Response) => {
  try {
    const todayStr = new Date().toISOString().split('T')[0];
    const [departments, todayEntries, availRows, snapshot] = await Promise.all([
      prisma.departments.findMany(),
      prisma.queue_entries.findMany({ where: { queueDate: todayStr } }),
      prisma.doctor_availability.findMany(),
      prisma.queue_status_snapshots.findFirst({ orderBy: { createdAt: 'desc' } }),
    ]);

    const deptMap: Record<string, { currentWait: number; peopleInQueue: number; status: string; countersOpen: number }> = {};
    for (const d of departments) {
      const deptWaiting = todayEntries.filter(q => q.departmentId.toLowerCase() === d.id.toLowerCase() && q.status === 'WAITING').length;
      const openDocs = availRows.filter(a => a.departmentId.toLowerCase() === d.id.toLowerCase() && a.status !== 'OFF_DUTY').length;
      const estWait = deptWaiting * 12;
      deptMap[d.id] = {
        currentWait: estWait,
        peopleInQueue: deptWaiting,
        status: deptWaiting >= 8 ? 'busy' : deptWaiting >= 3 ? 'moderate' : 'low',
        countersOpen: Math.max(1, openDocs),
      };
    }

    return res.json({
      departments: deptMap,
      services: snapshot?.services || {},
      lastUpdated: new Date().toISOString(),
      source: 'postgresql',
    });
  } catch (error) {
    console.error('Fetch hospital queue error:', error);
    return res.status(500).json({ error: 'Failed to fetch live queue status' });
  }
});

// GET /api/hospital/search?q=...
router.get('/search', (req: Request, res: Response) => {
  const query = String(req.query.q || '').trim();
  if (!query || query.length < 2) {
    return res.status(400).json({ error: 'Search query must be at least 2 characters' });
  }
  const results = search_all(query);
  return res.json({ query, results, total: results.departments.length + results.doctors.length + results.services.length });
});

export default router;
