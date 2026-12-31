import { Router, Request, Response } from 'express';
import prisma, { checkDatabaseHealth } from '../lib/prisma';
import { authenticateUser, requireRole } from '../middleware/auth';
import { logAuditEvent } from '../services/auditService';

const router = Router();

const CHART_COLORS = ['#3B82F6', '#10B981', '#EF4444', '#F59E0B', '#8B5CF6', '#EC4899', '#06B6D4', '#DC2626'];

// GET /api/admin/metrics & /api/admin/overview — Live PostgreSQL aggregations (Admin Only)
router.get(['/metrics', '/overview'], authenticateUser, requireRole(['admin']), async (_req: Request, res: Response) => {
  try {
    const todayStr = new Date().toISOString().split('T')[0];

    const [
      departments,
      appointments,
      queueEntries,
      patientsCount,
      doctorsCount,
      usersCount,
      reportsCount,
      auditLogsCount,
      availRows,
    ] = await Promise.all([
      prisma.departments.findMany({ orderBy: { name: 'asc' } }),
      prisma.appointments.findMany(),
      prisma.queue_entries.findMany(),
      prisma.patients.count({ where: { patientId: { not: 'SYSTEM' } } }),
      prisma.doctors.count(),
      prisma.users.count(),
      prisma.medical_reports.count(),
      prisma.audit_logs.count(),
      prisma.doctor_availability.findMany(),
    ]);

    const todayQueue = queueEntries.filter(q => q.queueDate === todayStr);
    const todayAppointments = appointments.filter(a => a.date === todayStr);
    const completedQueue = queueEntries.filter(q => q.status === 'COMPLETED').length;
    const totalActivity = appointments.length + queueEntries.length + auditLogsCount;
    const emergencyCount = queueEntries.filter(q => q.priority === 'EMERGENCY').length;

    const deptCounts: Record<string, number> = {};
    for (const apt of appointments) {
      deptCounts[apt.departmentName] = (deptCounts[apt.departmentName] || 0) + 1;
    }
    for (const q of queueEntries) {
      deptCounts[q.departmentName] = (deptCounts[q.departmentName] || 0) + 1;
    }

    const totalDeptEvents = Math.max(1, Object.values(deptCounts).reduce((a, b) => a + b, 0));
    const departmentRequests = Object.entries(deptCounts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 9)
      .map(([department, requests]) => ({
        department,
        requests,
        percentage: Number(((requests / totalDeptEvents) * 100).toFixed(1)),
      }));

    const intentBreakdown = [
      { intent: 'Appointments', count: appointments.length, color: CHART_COLORS[0] },
      { intent: 'Queue Check-ins', count: queueEntries.length, color: CHART_COLORS[1] },
      { intent: 'Medical Reports', count: reportsCount, color: CHART_COLORS[2] },
      { intent: 'Patient Profiles', count: patientsCount, color: CHART_COLORS[3] },
      { intent: 'Audit Events', count: auditLogsCount, color: CHART_COLORS[4] },
      { intent: 'Emergency Priority', count: emergencyCount, color: CHART_COLORS[7] },
    ];

    const waitTimes = departments.slice(0, 6).map(d => {
      const waiting = todayQueue.filter(q => q.departmentId === d.id && q.status === 'WAITING').length;
      return {
        department: d.name,
        avgWait: waiting * 12,
        trend: waiting >= 5 ? 'up' : waiting === 0 ? 'down' : 'stable',
      };
    });

    const hourlyCounts = new Array(24).fill(0);
    for (const q of queueEntries) {
      hourlyCounts[new Date(q.checkedInAt).getHours()] += 1;
    }
    const hourlyTraffic = [7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20].map(h => ({
      hour: h === 12 ? '12 PM' : h > 12 ? `${h - 12} PM` : `${h} AM`,
      requests: hourlyCounts[h],
    }));

    const dayLabels = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const dayCounts = new Array(7).fill(0);
    for (const q of queueEntries) {
      dayCounts[new Date(q.createdAt).getDay()] += 1;
    }
    const weeklyTrend = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(day => ({
      day,
      requests: dayCounts[dayLabels.indexOf(day)],
    }));

    const activeDoctorsCount = availRows.filter(a => a.status !== 'OFF_DUTY').length;

    return res.json({
      overview: {
        totalNavigationRequests: totalActivity,
        totalRequestsToday: todayAppointments.length + todayQueue.length,
        avgResponseTime: 0.4,
        navigationCompletionRate: queueEntries.length > 0
          ? Number(((completedQueue / queueEntries.length) * 100).toFixed(1))
          : 0,
        emergencyRequests: emergencyCount,
        activeSessionsNow: activeDoctorsCount,
        totalPatients: patientsCount,
        totalDoctors: doctorsCount,
        totalUsers: usersCount,
        totalAppointments: appointments.length,
        totalReports: reportsCount,
      },
      departmentRequests,
      intentBreakdown,
      hourlyTraffic,
      waitTimes,
      frequentQuestions: [
        { question: 'Where is the Cardiology wing?', count: deptCounts['Cardiology'] || 0 },
        { question: 'Where is Orthopedics OPD?', count: deptCounts['Orthopedics'] || 0 },
        { question: 'Where is Radiology / MRI?', count: deptCounts['Radiology'] || 0 },
        { question: 'Where is General Medicine?', count: deptCounts['General Medicine'] || 0 },
      ],
      insights: [
        {
          id: 1,
          type: 'database',
          icon: '🗄️',
          title: 'Live PostgreSQL Metrics',
          message: `Showing live counts across ${patientsCount} patients, ${doctorsCount} doctors, ${appointments.length} appointments, and ${queueEntries.length} queue entries.`,
          priority: 'low',
        },
        {
          id: 2,
          type: 'queue',
          icon: '⏱️',
          title: 'Today’s Queue Activity',
          message: `${todayQueue.filter(q => q.status === 'WAITING').length} patients currently waiting across ${activeDoctorsCount} active doctors.`,
          priority: todayQueue.filter(q => q.status === 'WAITING').length >= 10 ? 'high' : 'medium',
        },
        {
          id: 3,
          type: 'reports',
          icon: '📄',
          title: 'Clinical Reports Tracked',
          message: `${reportsCount} medical reports stored securely with ${auditLogsCount} immutable audit events recorded.`,
          priority: 'medium',
        },
      ],
      weeklyTrend,
    });
  } catch (error) {
    console.error('Admin metrics error:', error);
    return res.status(500).json({ error: 'Failed to compute hospital analytics from PostgreSQL' });
  }
});

// GET /api/admin/audit-logs — Global Audit Trail (Admin Only)
router.get('/audit-logs', authenticateUser, requireRole(['admin']), async (req: Request, res: Response) => {
  try {
    const limit = Math.min(200, Math.max(1, Number(req.query.limit) || 50));
    const offset = Math.max(0, Number(req.query.offset) || 0);
    const action = typeof req.query.action === 'string' && req.query.action.trim() ? req.query.action.trim() : undefined;

    const where = action ? { action: { contains: action, mode: 'insensitive' as const } } : {};
    const [logs, total] = await Promise.all([
      prisma.audit_logs.findMany({
        where,
        orderBy: { timestamp: 'desc' },
        take: limit,
        skip: offset,
      }),
      prisma.audit_logs.count({ where }),
    ]);

    return res.json({
      success: true,
      total,
      limit,
      offset,
      logs: logs.map(l => ({ ...l, timestamp: l.timestamp.toISOString() })),
    });
  } catch (error) {
    console.error('Admin audit logs error:', error);
    return res.status(500).json({ error: 'Failed to retrieve audit logs' });
  }
});

// GET /api/admin/system-health — Real DB + runtime health (Admin Only)
router.get('/system-health', authenticateUser, requireRole(['admin']), async (_req: Request, res: Response) => {
  const dbHealth = await checkDatabaseHealth();
  return res.json({
    status: dbHealth.ok ? 'healthy' : 'degraded',
    database: dbHealth,
    aiMode: process.env.GEMINI_API_KEY ? 'live-gemini' : process.env.OPENAI_API_KEY ? 'live-openai' : 'demo-mock',
    uptimeSeconds: Math.round(process.uptime()),
    memoryUsageMB: Math.round(process.memoryUsage().rss / 1024 / 1024),
    nodeVersion: process.version,
    environment: process.env.NODE_ENV || 'development',
    timestamp: new Date().toISOString(),
  });
});

// ─── Admin Department CRUD ───────────────────────────────────────────────────
router.post('/departments', authenticateUser, requireRole(['admin']), async (req: Request, res: Response) => {
  try {
    const {
      id, name, shortName, floor = 1, building = 'Main Block', wing = 'East Wing',
      room = 'Room 101', counter = 'C1', description = '', openingTime = '08:00',
      closingTime = '20:00', is24x7 = false, phone, services = [], color = '#125B50',
    } = req.body;

    if (!name || typeof name !== 'string' || !name.trim()) {
      return res.status(400).json({ error: 'Department name is required' });
    }
    const deptId = (id && typeof id === 'string' && id.trim())
      ? id.trim().toLowerCase().replace(/[^a-z0-9_]/g, '_')
      : name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');

    const created = await prisma.departments.create({
      data: {
        id: deptId,
        name: name.trim(),
        shortName: (shortName || name.trim().slice(0, 12)).trim(),
        floor: Number(floor) || 0,
        building: String(building),
        wing: String(wing),
        room: String(room),
        counter: String(counter),
        description: String(description || `${name.trim()} specialist department`),
        hours: { mon_fri: `${openingTime} - ${closingTime}`, sat: `${openingTime} - ${closingTime}`, sun: is24x7 ? '24 Hours' : 'Closed' },
        openingTime: String(openingTime),
        closingTime: String(closingTime),
        is24x7: Boolean(is24x7),
        phone: phone ? String(phone) : null,
        services: Array.isArray(services) ? services : [],
        accessibilityFeatures: ['Wheelchair Ramp', 'Elevator Access'],
        nearestElevator: 'Elevator A',
        nearestStairs: 'Stairs A',
        walkFromMain: '2 min walk from Main Lobby',
        color: String(color),
      },
    });

    await logAuditEvent({
      userId: req.user!.id,
      userName: req.user!.name,
      userRole: req.user!.role,
      action: 'ADMIN_DEPARTMENT_CREATED',
      patientId: 'SYSTEM',
      details: `Created department ${created.name} (${created.id})`,
    });

    return res.status(201).json({ success: true, department: created });
  } catch (err: any) {
    if (err.code === 'P2002') {
      return res.status(409).json({ error: 'A department with this ID already exists.' });
    }
    console.error('Create department error:', err);
    return res.status(500).json({ error: 'Failed to create department' });
  }
});

router.patch('/departments/:id', authenticateUser, requireRole(['admin']), async (req: Request, res: Response) => {
  try {
    const { name, shortName, floor, building, wing, room, counter, description, openingTime, closingTime, is24x7, phone, color } = req.body;
    const data: Record<string, any> = {};
    if (name !== undefined) data.name = String(name).trim();
    if (shortName !== undefined) data.shortName = String(shortName).trim();
    if (floor !== undefined) data.floor = Number(floor);
    if (building !== undefined) data.building = String(building);
    if (wing !== undefined) data.wing = String(wing);
    if (room !== undefined) data.room = String(room);
    if (counter !== undefined) data.counter = String(counter);
    if (description !== undefined) data.description = String(description);
    if (openingTime !== undefined) data.openingTime = String(openingTime);
    if (closingTime !== undefined) data.closingTime = String(closingTime);
    if (is24x7 !== undefined) data.is24x7 = Boolean(is24x7);
    if (phone !== undefined) data.phone = phone ? String(phone) : null;
    if (color !== undefined) data.color = String(color);

    const updated = await prisma.departments.update({ where: { id: req.params.id }, data });
    await logAuditEvent({
      userId: req.user!.id,
      userName: req.user!.name,
      userRole: req.user!.role,
      action: 'ADMIN_DEPARTMENT_UPDATED',
      patientId: 'SYSTEM',
      details: `Updated department ${updated.name} (${updated.id})`,
    });
    return res.json({ success: true, department: updated });
  } catch (err: any) {
    if (err.code === 'P2025') return res.status(404).json({ error: 'Department not found' });
    console.error('Update department error:', err);
    return res.status(500).json({ error: 'Failed to update department' });
  }
});

router.delete('/departments/:id', authenticateUser, requireRole(['admin']), async (req: Request, res: Response) => {
  try {
    const deleted = await prisma.departments.delete({ where: { id: req.params.id } });
    await logAuditEvent({
      userId: req.user!.id,
      userName: req.user!.name,
      userRole: req.user!.role,
      action: 'ADMIN_DEPARTMENT_DELETED',
      patientId: 'SYSTEM',
      details: `Deleted department ${deleted.name} (${deleted.id})`,
    });
    return res.json({ success: true, message: `Department '${deleted.name}' deleted.` });
  } catch (err: any) {
    if (err.code === 'P2003') return res.status(409).json({ error: 'Cannot delete department while doctors, appointments, or services reference it.' });
    if (err.code === 'P2025') return res.status(404).json({ error: 'Department not found' });
    console.error('Delete department error:', err);
    return res.status(500).json({ error: 'Failed to delete department' });
  }
});

// ─── Admin Hospital Services CRUD ────────────────────────────────────────────
router.post('/services', authenticateUser, requireRole(['admin']), async (req: Request, res: Response) => {
  try {
    const {
      id, name, category = 'Diagnostic', department, floor = 1, building = 'Diagnostic Block',
      room = 'Room 201', counter = 'S1', hours = '08:00 AM - 08:00 PM',
      estimatedWaitTime = 15, estimatedTestTime = 20, resultsIn = 'Same Day',
      cost = '₹500', description = '', preparation = 'No special preparation required.',
    } = req.body;

    if (!name || !department) {
      return res.status(400).json({ error: 'Service name and department are required' });
    }
    const svcId = (id && typeof id === 'string' && id.trim())
      ? id.trim().toLowerCase().replace(/[^a-z0-9_]/g, '_')
      : `svc_${name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '')}`;

    const created = await prisma.hospital_services.create({
      data: {
        id: svcId,
        name: String(name).trim(),
        aliases: [],
        category: String(category),
        department: String(department),
        floor: Number(floor) || 0,
        building: String(building),
        room: String(room),
        counter: String(counter),
        hours: String(hours),
        appointmentRequired: false,
        walkIn: true,
        estimatedWaitTime: Number(estimatedWaitTime) || 15,
        estimatedTestTime: Number(estimatedTestTime) || 20,
        resultsIn: String(resultsIn),
        requiredDocuments: ['Patient ID'],
        optionalDocuments: [],
        preparation: String(preparation),
        cost: String(cost),
        description: String(description || `${name} at NovaCare Hospital`),
      },
    });

    await logAuditEvent({
      userId: req.user!.id,
      userName: req.user!.name,
      userRole: req.user!.role,
      action: 'ADMIN_SERVICE_CREATED',
      patientId: 'SYSTEM',
      details: `Created hospital service ${created.name} (${created.id})`,
    });

    return res.status(201).json({ success: true, service: created });
  } catch (err: any) {
    if (err.code === 'P2002') return res.status(409).json({ error: 'A service with this ID already exists.' });
    if (err.code === 'P2003') return res.status(400).json({ error: 'Invalid department ID.' });
    console.error('Create service error:', err);
    return res.status(500).json({ error: 'Failed to create service' });
  }
});

router.delete('/services/:id', authenticateUser, requireRole(['admin']), async (req: Request, res: Response) => {
  try {
    const deleted = await prisma.hospital_services.delete({ where: { id: req.params.id } });
    await logAuditEvent({
      userId: req.user!.id,
      userName: req.user!.name,
      userRole: req.user!.role,
      action: 'ADMIN_SERVICE_DELETED',
      patientId: 'SYSTEM',
      details: `Deleted hospital service ${deleted.name} (${deleted.id})`,
    });
    return res.json({ success: true, message: `Service '${deleted.name}' deleted.` });
  } catch (err: any) {
    if (err.code === 'P2025') return res.status(404).json({ error: 'Service not found' });
    console.error('Delete service error:', err);
    return res.status(500).json({ error: 'Failed to delete service' });
  }
});

// ─── Admin Doctors CRUD ──────────────────────────────────────────────────────
router.post('/doctors', authenticateUser, requireRole(['admin']), async (req: Request, res: Response) => {
  try {
    const {
      name, title = 'Consultant', department, specialization, qualifications = 'MBBS, MD',
      experience = 5, floor = 2, room = 'Room 201', consultationFee = 800,
      availableDays = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'],
      slots = ['09:00 AM', '10:00 AM', '11:00 AM', '02:00 PM', '03:00 PM'],
    } = req.body;

    if (!name || !department) {
      return res.status(400).json({ error: 'Doctor name and department are required' });
    }
    const cleanName = String(name).trim();
    const docId = `dr_${cleanName.toLowerCase().replace(/^dr\.?\s*/i, '').replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '')}`;

    const dept = await prisma.departments.findUnique({ where: { id: String(department) } });
    if (!dept) return res.status(400).json({ error: 'Department does not exist' });

    const created = await prisma.$transaction(async (tx) => {
      const doc = await tx.doctors.create({
        data: {
          id: docId,
          name: cleanName.startsWith('Dr.') ? cleanName : `Dr. ${cleanName}`,
          title: String(title),
          department: dept.id,
          specialization: String(specialization || dept.name),
          qualifications: String(qualifications),
          experience: Number(experience) || 5,
          floor: Number(floor) ?? dept.floor,
          room: String(room || dept.room),
          availableDays: Array.isArray(availableDays) ? availableDays : [],
          slots: Array.isArray(slots) ? slots : [],
          consultationFee: Number(consultationFee) || 800,
          rating: 4.8,
          totalPatients: 0,
        },
      });
      await tx.doctor_availability.create({
        data: {
          doctorId: doc.id,
          doctorName: doc.name,
          departmentId: dept.id,
          departmentName: dept.name,
          roomNumber: doc.room,
          floor: doc.floor,
          status: 'AVAILABLE',
          avgConsultationMinutes: 12,
          updatedAt: new Date(),
        },
      });
      return doc;
    });

    await logAuditEvent({
      userId: req.user!.id,
      userName: req.user!.name,
      userRole: req.user!.role,
      action: 'ADMIN_DOCTOR_CREATED',
      patientId: 'SYSTEM',
      details: `Created doctor profile ${created.name} (${created.id})`,
    });

    return res.status(201).json({ success: true, doctor: created });
  } catch (err: any) {
    if (err.code === 'P2002') return res.status(409).json({ error: 'A doctor with this ID already exists.' });
    console.error('Create doctor error:', err);
    return res.status(500).json({ error: 'Failed to create doctor' });
  }
});

export default router;
