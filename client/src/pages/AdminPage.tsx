import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  LayoutDashboard, TrendingUp, TrendingDown, Minus, Users, Clock,
  Navigation, AlertTriangle, Activity, FileText, Eye, Download,
  CheckCircle2, RefreshCw, X, Sparkles, Filter, Stethoscope, FileCheck,
  Shield, UserCheck, UserPlus, Search, Edit3
} from 'lucide-react';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  PieChart, Pie, Cell, Legend, LineChart, Line, AreaChart, Area
} from 'recharts';
import toast from 'react-hot-toast';
import {
  getAdminMetrics, getAllReports, markReportAsViewed, getDoctors,
  getUsersList, updateUserRole, updateUserStatus, getAdminQueueOverview
} from '../lib/api';
import { AdminCatalogTab, AdminAuditLogsTab, AdminSystemHealthTab } from '../components/admin/AdminExtraTabs';
import type { AdminMetrics, MedicalReport, Doctor, User, UserRole } from '../types';
import { useLanguageStore } from '../store/languageStore';
import { useQueueRealtime } from '../hooks/useQueueRealtime';

const CHART_COLORS = ['#125B50', '#2C6975', '#68B2A0', '#9BC7BE', '#439682', '#0C443C'];

const DEPT_KEY_MAP: Record<string, string> = {
  'Radiology': 'dept.radiology',
  'Pathology/Lab': 'dept.pathology',
  'Cardiology': 'dept.cardiology',
  'General Medicine': 'dept.general_medicine',
  'Orthopedics': 'dept.orthopedics',
  'Pharmacy': 'dept.pharmacy',
  'Billing': 'dept.billing',
  'Neurology': 'dept.neurology',
  'Registration': 'dept.registration',
  'Others': 'dept.others',
  'Emergency': 'dept.emergency',
  'Pediatrics': 'dept.pediatrics',
  'Oncology': 'dept.oncology',
  'ENT': 'dept.ent'
};

function StatCard({ value, label, icon: Icon, sub }: { value: string | number; label: string; icon: any; sub?: string }) {
  return (
    <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="card bg-white border border-slate-200 p-5 rounded-2xl shadow-xs space-y-2">
      <div className="flex items-start justify-between">
        <div>
          <div className="text-[10px] text-slate-400 font-extrabold uppercase tracking-wider">{label}</div>
          <div className="text-2xl font-black text-[#125B50] mt-0.5">{value}</div>
          {sub && <div className="text-[10px] text-emerald-700 font-bold mt-0.5">{sub}</div>}
        </div>
        <div className="w-9 h-9 rounded-xl bg-teal-50 flex items-center justify-center text-[#125B50]">
          <Icon className="w-4 h-4" />
        </div>
      </div>
    </motion.div>
  );
}

function TrendIcon({ trend }: { trend: string }) {
  if (trend === 'up') return <TrendingUp className="w-3.5 h-3.5 text-amber-500" />;
  if (trend === 'down') return <TrendingDown className="w-3.5 h-3.5 text-emerald-600" />;
  return <Minus className="w-3.5 h-3.5 text-slate-400" />;
}

export default function AdminPage() {
  const { t, language } = useLanguageStore();
  const [activeTab, setActiveTab] = useState<'analytics' | 'queue' | 'reports' | 'users' | 'catalog' | 'audit' | 'health'>('analytics');
  const [metrics, setMetrics] = useState<AdminMetrics | null>(null);
  const [reports, setReports] = useState<MedicalReport[]>([]);
  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [usersList, setUsersList] = useState<User[]>([]);
  const [queueOverview, setQueueOverview] = useState<any | null>(null);
  const [userRoleFilter, setUserRoleFilter] = useState<string>('all');
  const [userSearchQuery, setUserSearchQuery] = useState<string>('');
  const [loading, setLoading] = useState(true);

  // Real-time Queue hook
  useQueueRealtime((event) => {
    if (['QUEUE_CHECKED_IN', 'PATIENT_CALLED', 'QUEUE_STATUS_CHANGED', 'PRIORITY_UPDATED', 'DOCTOR_STATUS_CHANGED'].includes(event.type)) {
      loadQueueOverview();
    }
  });

  const loadQueueOverview = async () => {
    try {
      const qRes = await getAdminQueueOverview();
      if (qRes.success) {
        setQueueOverview(qRes);
      }
    } catch {}
  };

  useEffect(() => {
    Promise.all([
      getAdminMetrics(),
      getAllReports().catch(() => ({ reports: [], total: 0 })),
      getDoctors().catch(() => ({ doctors: [], total: 0 })),
      getUsersList().catch(() => ({ users: [], total: 0 })),
      getAdminQueueOverview().catch(() => null)
    ]).then(([m, r, d, u, q]) => {
      setMetrics(m);
      setReports(r.reports);
      setDoctors(d.doctors);
      setUsersList(u.users);
      if (q && q.success) setQueueOverview(q);
    }).finally(() => setLoading(false));
  }, []);

  const handleRoleChange = async (userId: string, newRole: string) => {
    try {
      const res = await updateUserRole(userId, newRole);
      if (res.success) {
        toast.success(t('admin.role_updated_success', 'Role updated successfully'));
        setUsersList(prev => prev.map(u => u.id === userId ? { ...u, role: newRole as UserRole } : u));
      }
    } catch {
      toast.error(t('admin.role_update_failed', 'Failed to update user role'));
    }
  };

  const getDeptLabel = (deptName: string) => {
    const key = DEPT_KEY_MAP[deptName];
    return key ? t(key, deptName) : deptName;
  };

  const filteredUsers = usersList.filter(u => {
    if (userRoleFilter !== 'all' && u.role !== userRoleFilter) return false;
    if (userSearchQuery.trim()) {
      const q = userSearchQuery.toLowerCase();
      return (
        u.name.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.role.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const chartData = metrics?.departmentRequests?.map(d => ({
    ...d,
    displayName: getDeptLabel(d.department)
  })) || [];

  return (
    <div className="min-h-screen bg-[#F4F7F6] p-4 sm:p-6 lg:p-8 space-y-6 max-w-6xl mx-auto text-slate-900 font-sans">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#125B50] flex items-center justify-center text-white shadow-xs">
              <LayoutDashboard className="w-5 h-5" />
            </div>
            <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight">
              {t('admin.title', 'Hospital Operations Analytics & RBAC')}
            </h1>
          </div>
          <p className="text-xs text-slate-500 font-medium mt-1">
            {t('admin.subtitle', 'NovaCare Operational Intelligence, Patient Footfall, and Role Governance')}
          </p>
        </div>

        {/* Tab Controls */}
        <div className="flex items-center gap-1.5 p-1 bg-slate-200/70 rounded-xl text-xs font-bold self-start sm:self-auto flex-wrap">
          <button
            onClick={() => setActiveTab('analytics')}
            className={`px-4 py-2 rounded-lg transition-all cursor-pointer ${
              activeTab === 'analytics' ? 'bg-white text-[#125B50] shadow-sm font-extrabold' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {t('admin.tab_analytics', 'Analytics')}
          </button>
          <button
            onClick={() => setActiveTab('queue')}
            className={`px-4 py-2 rounded-lg transition-all cursor-pointer flex items-center gap-1.5 ${
              activeTab === 'queue' ? 'bg-white text-[#125B50] shadow-sm font-extrabold' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <span>Live OPD Queues</span>
            {queueOverview?.summary?.totalWaiting > 0 && (
              <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-amber-500 text-white font-black">
                {queueOverview.summary.totalWaiting}
              </span>
            )}
          </button>
          <button
            onClick={() => setActiveTab('reports')}
            className={`px-4 py-2 rounded-lg transition-all cursor-pointer ${
              activeTab === 'reports' ? 'bg-white text-[#125B50] shadow-sm font-extrabold' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {t('admin.tab_audit', 'Diagnostic Audit')} ({reports.length})
          </button>
          <button
            onClick={() => setActiveTab('users')}
            className={`px-4 py-2 rounded-lg transition-all cursor-pointer ${
              activeTab === 'users' ? 'bg-white text-[#125B50] shadow-sm font-extrabold' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {t('admin.tab_rbac', 'RBAC Users')} ({usersList.length})
          </button>
          <button
            onClick={() => setActiveTab('catalog')}
            className={`px-4 py-2 rounded-lg transition-all cursor-pointer ${
              activeTab === 'catalog' ? 'bg-white text-[#125B50] shadow-sm font-extrabold' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Catalog
          </button>
          <button
            onClick={() => setActiveTab('audit')}
            className={`px-4 py-2 rounded-lg transition-all cursor-pointer ${
              activeTab === 'audit' ? 'bg-white text-[#125B50] shadow-sm font-extrabold' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Audit Logs
          </button>
          <button
            onClick={() => setActiveTab('health')}
            className={`px-4 py-2 rounded-lg transition-all cursor-pointer ${
              activeTab === 'health' ? 'bg-white text-[#125B50] shadow-sm font-extrabold' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Health
          </button>
        </div>
      </div>

      {loading ? (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map(i => (
            <div key={i} className="card bg-white border border-slate-200 animate-pulse h-28 rounded-2xl" />
          ))}
        </div>
      ) : activeTab === 'queue' && queueOverview ? (
        <div className="space-y-6">
          {/* Top Live Queue KPI row */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <StatCard
              label="TOTAL PATIENTS WAITING"
              value={queueOverview.summary.totalWaiting}
              icon={Users}
              sub="Across all OPD departments"
            />
            <StatCard
              label="IN ACTIVE CONSULTATION"
              value={queueOverview.summary.totalInConsultation}
              icon={Activity}
              sub="Currently with doctors"
            />
            <StatCard
              label="COMPLETED TODAY"
              value={queueOverview.summary.totalCompleted}
              icon={CheckCircle2}
              sub="Consultations finalized"
            />
            <StatCard
              label="ACTIVE OPD DOCTORS"
              value={queueOverview.summary.activeDoctorsCount}
              icon={Stethoscope}
              sub="Online in clinic"
            />
          </div>

          {/* Department Workload Table */}
          <div className="card bg-white border border-slate-200 p-5 rounded-2xl shadow-xs space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-extrabold text-slate-900">Department Real-Time Queue & Workload</h3>
              <span className="text-[11px] text-slate-400 font-medium">Auto-synced via Live EventStream</span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-400 font-bold">
                    <th className="pb-2">Department</th>
                    <th className="pb-2">Location / Room</th>
                    <th className="pb-2 text-center">Waiting Line</th>
                    <th className="pb-2 text-center">In Clinic</th>
                    <th className="pb-2 text-center">Completed</th>
                    <th className="pb-2 text-center">Active Specialists</th>
                    <th className="pb-2 text-right">Est. Queue Wait</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-slate-800 font-medium">
                  {queueOverview.departments.map((d: any) => (
                    <tr key={d.departmentId} className="hover:bg-slate-50">
                      <td className="py-3 font-bold text-slate-900">{d.departmentName}</td>
                      <td className="py-3 text-slate-500">Floor {d.floor} · {d.room}</td>
                      <td className="py-3 text-center">
                        <span className={`px-2.5 py-0.5 rounded-full font-black text-[11px] ${
                          d.waiting > 0 ? 'bg-amber-100 text-amber-900' : 'bg-slate-100 text-slate-500'
                        }`}>
                          {d.waiting}
                        </span>
                      </td>
                      <td className="py-3 text-center font-bold text-emerald-600">{d.inConsult}</td>
                      <td className="py-3 text-center text-slate-500">{d.completed}</td>
                      <td className="py-3 text-center font-bold text-[#125B50]">{d.activeDoctors}</td>
                      <td className="py-3 text-right font-black text-slate-700">~{d.estimatedWait} min</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : activeTab === 'analytics' && metrics ? (
        <div className="space-y-6">
          {/* Top KPI row */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <StatCard
              label={t('admin.kpi_active_sessions', 'ACTIVE WAYFINDING SESSIONS')}
              value={metrics.overview.activeSessionsNow}
              icon={Activity}
              sub={t('admin.kpi_live_in_hospital', 'Live in Hospital')}
            />
            <StatCard
              label={t('admin.kpi_total_queries', "TODAY'S TOTAL QUERIES")}
              value={metrics.overview.totalRequestsToday}
              icon={Navigation}
              sub={t('admin.kpi_vs_yesterday', '+14% vs yesterday')}
            />
            <StatCard
              label={t('admin.kpi_avg_latency', 'AVG RESPONSE LATENCY')}
              value={`${metrics.overview.avgResponseTime}ms`}
              icon={Clock}
              sub={t('admin.kpi_fast_ai', 'Fast AI Processing')}
            />
            <StatCard
              label={t('admin.kpi_active_emergency', 'ACTIVE EMERGENCY ALERTS')}
              value={metrics.overview.emergencyRequests}
              icon={AlertTriangle}
              sub={metrics.overview.emergencyRequests === 0 ? t('admin.kpi_trauma_clear', 'Trauma Clear') : t('admin.kpi_active_trauma', 'Active Trauma')}
            />
          </div>

          {/* Department Traffic & Demand Breakdown */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* Department Requests */}
            <div className="card bg-white border border-slate-200 p-5 rounded-2xl shadow-xs space-y-4">
              <h3 className="text-sm font-extrabold text-slate-900">
                {t('admin.chart_dept_inquiries', 'Department Navigation Inquiries')}
              </h3>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis dataKey="displayName" stroke="#64748B" fontSize={11} interval={0} angle={-15} textAnchor="end" height={45} />
                    <YAxis stroke="#64748B" fontSize={11} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#FFFFFF',
                        borderRadius: '12px',
                        border: '1px solid #E2E8F0',
                        fontSize: '12px'
                      }}
                    />
                    <Bar dataKey="requests" fill="#125B50" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Wait Times by Wing */}
            <div className="card bg-white border border-slate-200 p-5 rounded-2xl shadow-xs space-y-4">
              <h3 className="text-sm font-extrabold text-slate-900">
                {t('admin.queue_title', 'Live Clinic Queue & Wait Times')}
              </h3>
              <div className="divide-y divide-slate-100 text-xs">
                {metrics.waitTimes.map((item, idx) => (
                  <div key={idx} className="py-3 flex items-center justify-between">
                    <div>
                      <div className="font-bold text-slate-900">{getDeptLabel(item.department)}</div>
                      <div className="text-[10px] text-slate-400">{t('admin.avg_consult_wait', 'Average consultation wait')}</div>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="font-black text-sm text-[#125B50]">{item.avgWait} {t('admin.mins', 'mins')}</span>
                      <TrendIcon trend={item.trend} />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      ) : activeTab === 'reports' ? (
        <div className="card bg-white border border-slate-200 p-5 rounded-2xl shadow-xs space-y-4">
          <h3 className="text-sm font-extrabold text-slate-900">{t('admin.audit_title', 'Hospital-wide Diagnostic Transmissions')}</h3>
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead>
                <tr className="border-b border-slate-200 text-slate-400 font-bold">
                  <th className="pb-2">{t('admin.th_patient', 'Patient')}</th>
                  <th className="pb-2">{t('admin.th_file', 'File')}</th>
                  <th className="pb-2">{t('admin.th_attending_doctor', 'Attending Doctor')}</th>
                  <th className="pb-2">{t('admin.th_status', 'Status')}</th>
                  <th className="pb-2 text-right">{t('admin.th_timestamp', 'Timestamp')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-800 font-medium">
                {reports.map(r => (
                  <tr key={r.id} className="hover:bg-slate-50">
                    <td className="py-3 font-bold text-slate-900">{r.patientName}</td>
                    <td className="py-3 font-semibold text-[#125B50]">{r.fileName}</td>
                    <td className="py-3">{r.doctorName}</td>
                    <td className="py-3">
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-100 text-emerald-800 uppercase">
                        {t('status.' + r.status.toLowerCase(), r.status)}
                      </span>
                    </td>
                    <td className="py-3 text-right text-slate-400 font-mono text-[11px]">
                      {new Date(r.sharedTimestamp).toLocaleDateString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : activeTab === 'catalog' ? (
        <AdminCatalogTab />
      ) : activeTab === 'audit' ? (
        <AdminAuditLogsTab />
      ) : activeTab === 'health' ? (
        <AdminSystemHealthTab />
      ) : (
        /* RBAC Users */
        <div className="card bg-white border border-slate-200 p-5 rounded-2xl shadow-xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <h3 className="text-sm font-extrabold text-slate-900">{t('admin.rbac_title', 'Hospital User Role Management (RBAC)')}</h3>
            <input
              type="text"
              value={userSearchQuery}
              onChange={e => setUserSearchQuery(e.target.value)}
              placeholder={t('admin.search_users_placeholder', 'Search user...')}
              className="input-base text-xs py-1.5 px-3 w-full sm:w-56"
            />
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead>
                <tr className="border-b border-slate-200 text-slate-400 font-bold">
                  <th className="pb-2">{t('admin.th_username', 'User Name')}</th>
                  <th className="pb-2">{t('admin.th_email', 'Email')}</th>
                  <th className="pb-2">{t('admin.th_role', 'Current Role')}</th>
                  <th className="pb-2 text-right">{t('admin.th_permissions', 'Update Permissions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-800 font-medium">
                {filteredUsers.map(u => (
                  <tr key={u.id} className="hover:bg-slate-50">
                    <td className="py-3 font-bold text-slate-900">{u.name}</td>
                    <td className="py-3 text-slate-500">{u.email}</td>
                    <td className="py-3">
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-teal-50 text-[#125B50] uppercase">
                        {u.role === 'admin' ? t('admin.role_admin', 'Hospital Admin') : u.role === 'doctor' ? t('admin.role_doctor', 'Doctor') : t('admin.role_patient', 'Patient')}
                      </span>
                    </td>
                    <td className="py-3 text-right space-x-2 whitespace-nowrap">
                      <button
                        onClick={async () => {
                          const nextStatus = u.status === 'suspended' ? 'active' : 'suspended';
                          try {
                            await updateUserStatus(u.id, nextStatus);
                            setUsersList(prev => prev.map(x => x.id === u.id ? { ...x, status: nextStatus } : x));
                            toast.success(`Account ${nextStatus}`);
                          } catch {
                            toast.error('Failed to update status');
                          }
                        }}
                        className={`px-2 py-1 rounded text-[10px] font-bold cursor-pointer border ${
                          u.status === 'suspended'
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : 'bg-rose-50 text-rose-700 border-rose-200'
                        }`}
                      >
                        {u.status === 'suspended' ? 'Activate' : 'Suspend'}
                      </button>
                      <select
                        value={u.role}
                        onChange={e => handleRoleChange(u.id, e.target.value)}
                        className="input-base text-xs py-1 px-2.5 w-auto inline-block font-semibold cursor-pointer"
                      >
                        <option value="patient">{t('admin.role_patient', 'Patient')}</option>
                        <option value="doctor">{t('admin.role_doctor', 'Doctor')}</option>
                        <option value="admin">{t('admin.role_admin', 'Hospital Admin')}</option>
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
