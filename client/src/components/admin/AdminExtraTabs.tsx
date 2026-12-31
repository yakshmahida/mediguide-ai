import React, { useEffect, useState } from 'react';
import {
  Building2, Plus, Trash2, Shield, Activity, RefreshCw, Database, Server, Cpu, Clock
} from 'lucide-react';
import toast from 'react-hot-toast';
import {
  getDepartments, getServices, getDoctors,
  createDepartment, deleteDepartment,
  createHospitalService, deleteHospitalService,
  createDoctorProfile,
  getAdminAuditLogs, getAdminSystemHealth,
} from '../../lib/api';
import type { Department, Service, Doctor, AuditLogEntry } from '../../types';

export function AdminCatalogTab() {
  const [departments, setDepartments] = useState<Department[]>([]);
  const [services, setServices] = useState<Service[]>([]);
  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [section, setSection] = useState<'departments' | 'services' | 'doctors'>('departments');

  const [deptForm, setDeptForm] = useState({ name: '', floor: '1', building: 'Main Block', room: '', counter: 'C1' });
  const [svcForm, setSvcForm] = useState({ name: '', department: '', category: 'Diagnostic', cost: '₹500', room: 'Room 201' });
  const [docForm, setDocForm] = useState({ name: '', department: '', specialization: '', room: 'Room 301', consultationFee: '800' });

  const loadAll = async () => {
    const [d, s, doc] = await Promise.all([
      getDepartments().catch(() => ({ departments: [] })),
      getServices().catch(() => ({ services: [] })),
      getDoctors().catch(() => ({ doctors: [] })),
    ]);
    setDepartments(d.departments);
    setServices(s.services);
    setDoctors(doc.doctors);
    if (!svcForm.department && d.departments[0]) {
      setSvcForm(f => ({ ...f, department: d.departments[0].id }));
      setDocForm(f => ({ ...f, department: d.departments[0].id }));
    }
  };

  useEffect(() => { loadAll(); }, []);

  const handleAddDept = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await createDepartment({
        name: deptForm.name,
        floor: Number(deptForm.floor) || 1,
        building: deptForm.building,
        room: deptForm.room || 'Room 101',
        counter: deptForm.counter || 'C1',
      });
      toast.success('Department created');
      setDeptForm({ name: '', floor: '1', building: 'Main Block', room: '', counter: 'C1' });
      loadAll();
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Failed to create department');
    }
  };

  const handleAddService = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await createHospitalService({
        name: svcForm.name,
        department: svcForm.department,
        category: svcForm.category,
        cost: svcForm.cost,
        room: svcForm.room,
      });
      toast.success('Service created');
      setSvcForm(f => ({ ...f, name: '' }));
      loadAll();
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Failed to create service');
    }
  };

  const handleAddDoctor = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await createDoctorProfile({
        name: docForm.name,
        department: docForm.department,
        specialization: docForm.specialization,
        room: docForm.room,
        consultationFee: Number(docForm.consultationFee) || 800,
      });
      toast.success('Doctor added');
      setDocForm(f => ({ ...f, name: '', specialization: '' }));
      loadAll();
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Failed to add doctor');
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 flex-wrap">
        {(['departments', 'services', 'doctors'] as const).map(s => (
          <button
            key={s}
            onClick={() => setSection(s)}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-bold capitalize cursor-pointer border ${
              section === s ? 'bg-[#125B50] text-white border-[#125B50]' : 'bg-white text-slate-600 border-slate-200'
            }`}
          >
            {s} ({s === 'departments' ? departments.length : s === 'services' ? services.length : doctors.length})
          </button>
        ))}
      </div>

      {section === 'departments' && (
        <div className="card bg-white border border-slate-200 p-5 rounded-2xl space-y-4">
          <form onSubmit={handleAddDept} className="grid grid-cols-1 sm:grid-cols-5 gap-2 text-xs">
            <input required placeholder="Department Name" value={deptForm.name} onChange={e => setDeptForm(f => ({ ...f, name: e.target.value }))} className="input-base text-xs sm:col-span-2" />
            <input type="number" placeholder="Floor" value={deptForm.floor} onChange={e => setDeptForm(f => ({ ...f, floor: e.target.value }))} className="input-base text-xs" />
            <input placeholder="Room" value={deptForm.room} onChange={e => setDeptForm(f => ({ ...f, room: e.target.value }))} className="input-base text-xs" />
            <button type="submit" className="btn-primary text-xs py-2 font-bold flex items-center justify-center gap-1 cursor-pointer"><Plus className="w-3.5 h-3.5" /> Add</button>
          </form>
          <div className="divide-y divide-slate-100 text-xs">
            {departments.map(d => (
              <div key={d.id} className="py-2.5 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Building2 className="w-4 h-4 text-[#125B50]" />
                  <span className="font-bold text-slate-900">{d.name}</span>
                  <span className="text-slate-400">Floor {d.floor} · {d.room}</span>
                </div>
                <button
                  onClick={async () => {
                    try {
                      await deleteDepartment(d.id);
                      toast.success('Deleted');
                      loadAll();
                    } catch (err: any) {
                      toast.error(err.response?.data?.error || 'Cannot delete');
                    }
                  }}
                  className="p-1.5 text-slate-400 hover:text-rose-600 cursor-pointer"
                  title="Delete Department"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {section === 'services' && (
        <div className="card bg-white border border-slate-200 p-5 rounded-2xl space-y-4">
          <form onSubmit={handleAddService} className="grid grid-cols-1 sm:grid-cols-5 gap-2 text-xs">
            <input required placeholder="Service Name" value={svcForm.name} onChange={e => setSvcForm(f => ({ ...f, name: e.target.value }))} className="input-base text-xs sm:col-span-2" />
            <select value={svcForm.department} onChange={e => setSvcForm(f => ({ ...f, department: e.target.value }))} className="input-base text-xs">
              {departments.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
            </select>
            <input placeholder="Cost (e.g. ₹500)" value={svcForm.cost} onChange={e => setSvcForm(f => ({ ...f, cost: e.target.value }))} className="input-base text-xs" />
            <button type="submit" className="btn-primary text-xs py-2 font-bold flex items-center justify-center gap-1 cursor-pointer"><Plus className="w-3.5 h-3.5" /> Add</button>
          </form>
          <div className="divide-y divide-slate-100 text-xs">
            {services.map(s => (
              <div key={s.id} className="py-2.5 flex items-center justify-between gap-2">
                <div>
                  <span className="font-bold text-slate-900">{s.name}</span>
                  <span className="text-slate-400 ml-2">{s.category} · {s.cost} · {s.room}</span>
                </div>
                <button
                  onClick={async () => {
                    try {
                      await deleteHospitalService(s.id);
                      toast.success('Deleted');
                      loadAll();
                    } catch (err: any) {
                      toast.error(err.response?.data?.error || 'Cannot delete');
                    }
                  }}
                  className="p-1.5 text-slate-400 hover:text-rose-600 cursor-pointer"
                  title="Delete Service"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {section === 'doctors' && (
        <div className="card bg-white border border-slate-200 p-5 rounded-2xl space-y-4">
          <form onSubmit={handleAddDoctor} className="grid grid-cols-1 sm:grid-cols-5 gap-2 text-xs">
            <input required placeholder="Doctor Name" value={docForm.name} onChange={e => setDocForm(f => ({ ...f, name: e.target.value }))} className="input-base text-xs" />
            <select value={docForm.department} onChange={e => setDocForm(f => ({ ...f, department: e.target.value }))} className="input-base text-xs">
              {departments.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
            </select>
            <input placeholder="Specialization" value={docForm.specialization} onChange={e => setDocForm(f => ({ ...f, specialization: e.target.value }))} className="input-base text-xs" />
            <input placeholder="Room" value={docForm.room} onChange={e => setDocForm(f => ({ ...f, room: e.target.value }))} className="input-base text-xs" />
            <button type="submit" className="btn-primary text-xs py-2 font-bold flex items-center justify-center gap-1 cursor-pointer"><Plus className="w-3.5 h-3.5" /> Add</button>
          </form>
          <div className="divide-y divide-slate-100 text-xs">
            {doctors.map(d => (
              <div key={d.id} className="py-2.5 flex items-center justify-between gap-2">
                <div>
                  <span className="font-bold text-slate-900">{d.name}</span>
                  <span className="text-slate-400 ml-2">{d.department} · {d.specialization} · {d.room}</span>
                </div>
                <span className="text-[11px] font-bold text-[#125B50]">₹{d.consultationFee}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export function AdminAuditLogsTab() {
  const [logs, setLogs] = useState<AuditLogEntry[]>([]);
  const [total, setTotal] = useState(0);
  const [actionFilter, setActionFilter] = useState('');
  const [loading, setLoading] = useState(true);

  const load = async (q?: string) => {
    setLoading(true);
    try {
      const res = await getAdminAuditLogs({ limit: 50, action: q || undefined });
      setLogs(res.logs);
      setTotal(res.total);
    } catch {
      toast.error('Failed to load audit logs');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  return (
    <div className="card bg-white border border-slate-200 p-5 rounded-2xl space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Shield className="w-4 h-4 text-[#125B50]" />
          <h3 className="text-sm font-extrabold text-slate-900">Immutable Audit Logs ({total})</h3>
        </div>
        <div className="flex items-center gap-2">
          <input
            type="text"
            value={actionFilter}
            onChange={e => setActionFilter(e.target.value)}
            placeholder="Filter by action (e.g. REPORT, AUTH)..."
            className="input-base text-xs py-1.5 px-3 w-56"
          />
          <button onClick={() => load(actionFilter)} className="btn-secondary text-xs py-1.5 px-3 font-bold cursor-pointer">
            <RefreshCw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {loading ? (
        <div className="py-8 text-center text-xs text-slate-400">Loading audit events...</div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead>
              <tr className="border-b border-slate-200 text-slate-400 font-bold">
                <th className="pb-2">Timestamp</th>
                <th className="pb-2">Action</th>
                <th className="pb-2">Actor</th>
                <th className="pb-2">Patient</th>
                <th className="pb-2">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {logs.map(l => (
                <tr key={l.id} className="hover:bg-slate-50">
                  <td className="py-2.5 text-slate-400 whitespace-nowrap">{new Date(l.timestamp).toLocaleString()}</td>
                  <td className="py-2.5"><span className="px-2 py-0.5 rounded bg-teal-50 text-[#125B50] font-bold text-[10px]">{l.action}</span></td>
                  <td className="py-2.5 font-semibold text-slate-800">{l.userName} ({l.userRole})</td>
                  <td className="py-2.5 font-mono text-[11px] text-slate-500">{l.patientId}</td>
                  <td className="py-2.5 text-slate-600">{l.details}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export function AdminSystemHealthTab() {
  const [health, setHealth] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      setHealth(await getAdminSystemHealth());
    } catch {
      toast.error('Failed to check system health');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Activity className="w-4 h-4 text-[#125B50]" />
          <h3 className="text-sm font-extrabold text-slate-900">System Health & Runtime Diagnostics</h3>
        </div>
        <button onClick={load} className="btn-secondary text-xs py-1.5 px-3 font-bold flex items-center gap-1 cursor-pointer">
          <RefreshCw className="w-3.5 h-3.5" /> Refresh
        </button>
      </div>

      {loading || !health ? (
        <div className="card bg-white border border-slate-200 p-8 text-center text-xs text-slate-400">Checking services...</div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="card bg-white border border-slate-200 p-5 rounded-2xl space-y-1">
            <div className="text-[10px] font-bold uppercase text-slate-400 flex items-center gap-1"><Database className="w-3.5 h-3.5" /> PostgreSQL</div>
            <div className={`text-lg font-black ${health.database.ok ? 'text-emerald-700' : 'text-rose-600'}`}>
              {health.database.ok ? 'Connected' : 'Error'}
            </div>
            <div className="text-[11px] text-slate-500">Latency: {health.database.latencyMs} ms</div>
          </div>
          <div className="card bg-white border border-slate-200 p-5 rounded-2xl space-y-1">
            <div className="text-[10px] font-bold uppercase text-slate-400 flex items-center gap-1"><Server className="w-3.5 h-3.5" /> AI Engine</div>
            <div className="text-lg font-black text-[#125B50] uppercase">{health.aiMode}</div>
            <div className="text-[11px] text-slate-500">Env: {health.environment}</div>
          </div>
          <div className="card bg-white border border-slate-200 p-5 rounded-2xl space-y-1">
            <div className="text-[10px] font-bold uppercase text-slate-400 flex items-center gap-1"><Cpu className="w-3.5 h-3.5" /> Memory (RSS)</div>
            <div className="text-lg font-black text-slate-900">{health.memoryUsageMB} MB</div>
            <div className="text-[11px] text-slate-500">Node {health.nodeVersion}</div>
          </div>
          <div className="card bg-white border border-slate-200 p-5 rounded-2xl space-y-1">
            <div className="text-[10px] font-bold uppercase text-slate-400 flex items-center gap-1"><Clock className="w-3.5 h-3.5" /> Uptime</div>
            <div className="text-lg font-black text-slate-900">{health.uptimeSeconds}s</div>
            <div className="text-[11px] text-slate-500">Status: {health.status}</div>
          </div>
        </div>
      )}
    </div>
  );
}
