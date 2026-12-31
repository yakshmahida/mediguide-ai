import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Search, Stethoscope, MapPin, Clock, Navigation, Map,
  ChevronDown, ChevronUp, AlertCircle, Phone, UserRound,
  ShieldCheck, ArrowRight, X, Sparkles, CheckCircle2,
  Calendar, FileText, Activity, Building2, TestTube2
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { getDepartments, getServices, getDoctors } from '../lib/api';
import type { Department, Service, Doctor } from '../types';
import { getQueueStatusColor, getQueueStatusIcon } from '../lib/utils';
import { useAgentStore } from '../store/agentStore';
import { isDepartmentOpen, useHospitalTime } from '../lib/hospitalTime';
import { useLanguageStore } from '../store/languageStore';

type Tab = 'departments' | 'services' | 'doctors';

function DeptCard({
  dept,
  index,
  queueData,
  doctors
}: {
  dept: Department;
  index: number;
  queueData: Record<string, { currentWait: number; status: string }>;
  doctors: Doctor[];
}) {
  const [expanded, setExpanded] = useState(false);
  const navigate = useNavigate();
  const { setActiveFloor, setHighlightedDepartment } = useAgentStore();
  const { t } = useLanguageStore();

  const deptKey = `dept.${dept.id}`;
  const translatedName = t(deptKey, dept.name);
  const deptDoctors = doctors.filter(doc => doc.department === dept.id || doc.department?.toLowerCase() === dept.name.toLowerCase());
  const isOpen = isDepartmentOpen(dept);

  const handleViewOnMap = () => {
    setActiveFloor(dept.floor);
    setHighlightedDepartment(dept.id);
    navigate('/map');
  };

  const handleNavigate = () => {
    navigate('/assistant', { state: { initialMessage: `How do I get to ${dept.name}?` } });
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: index * 0.02, duration: 0.2 }}
      className="card bg-white p-5 rounded-2xl shadow-xs border border-slate-200 flex flex-col justify-between hover:border-[#125B50]/50 hover:shadow-md transition-all"
    >
      <div>
        <div className="flex items-start gap-3">
          {/* Accent indicator bar */}
          <div className="w-1.5 h-12 rounded-full bg-[#125B50] flex-shrink-0" />

          <div className="flex-1 min-w-0">
            {/* Header: Name + Status */}
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="font-extrabold text-slate-900 text-base leading-tight">{translatedName}</h3>
                <p className="text-xs text-slate-500 font-medium mt-0.5">{dept.description || 'Comprehensive clinical care and consultation'}</p>
              </div>

              {isOpen ? (
                <span className="badge-open inline-flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-600" />
                  {t('services.status_open', 'Open')}
                </span>
              ) : (
                <span className="badge-closed inline-flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-rose-600" />
                  {t('services.status_closed', 'Closed')}
                </span>
              )}
            </div>

            {/* Location & Hours */}
            <div className="mt-3.5 pt-3 border-t border-slate-100 space-y-1 text-xs text-slate-600 font-medium">
              <div className="flex items-center gap-2">
                <MapPin className="w-3.5 h-3.5 text-[#125B50] flex-shrink-0" />
                <span className="truncate">
                  {t('services.floor_level', 'Floor')} {dept.floor === 0 ? 'G (Ground)' : dept.floor} · {dept.building} · {dept.wing}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <Clock className="w-3.5 h-3.5 text-slate-400 flex-shrink-0" />
                <span>{dept.hours?.weekdays || '8:00 AM – 8:00 PM'}</span>
              </div>
            </div>
          </div>
        </div>

        {/* Expandable Drawer */}
        <AnimatePresence>
          {expanded && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              className="mt-3.5 pt-3 border-t border-slate-100 space-y-3"
            >
              <div className="text-xs text-slate-600 bg-slate-50 p-3 rounded-xl border border-slate-100 font-medium">
                {dept.description}
              </div>

              {deptDoctors.length > 0 && (
                <div>
                  <span className="text-[10px] font-bold text-[#125B50] uppercase tracking-wider block mb-1">
                    {t('services.tab_doctors', 'Specialist Doctors')} ({deptDoctors.length})
                  </span>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                    {deptDoctors.map(doc => (
                      <div key={doc.id} className="p-2.5 bg-slate-50 border border-slate-100 rounded-lg text-xs">
                        <div className="font-bold text-slate-900">{doc.name}</div>
                        <div className="text-[10px] text-[#125B50] font-semibold">{doc.specialization}</div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Action Buttons */}
      <div className="flex items-center gap-2 mt-4 pt-3.5 border-t border-slate-100">
        <button
          onClick={handleNavigate}
          className="flex-1 btn-primary text-xs py-2 justify-center font-bold cursor-pointer"
        >
          <Navigation className="w-3.5 h-3.5" />
          <span>{t('btn.navigate', 'Route')}</span>
        </button>

        <button
          onClick={handleViewOnMap}
          className="flex-1 btn-secondary text-xs py-2 justify-center font-semibold cursor-pointer"
        >
          <Map className="w-3.5 h-3.5 text-[#125B50]" />
          <span>{t('btn.view_map', 'Map')}</span>
        </button>

        <button
          onClick={() => setExpanded(!expanded)}
          className="p-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-500 cursor-pointer"
          title={expanded ? 'Collapse' : 'Details'}
        >
          {expanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </button>
      </div>
    </motion.div>
  );
}

function ServiceCard({
  service,
  index
}: {
  service: Service;
  index: number;
}) {
  const navigate = useNavigate();
  const { setActiveFloor } = useAgentStore();
  const { t } = useLanguageStore();

  const handleNavigate = () => {
    setActiveFloor(service.floor);
    navigate('/assistant', { state: { initialMessage: `How do I reach ${service.name} in ${service.department}?` } });
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: index * 0.02 }}
      className="card bg-white p-5 rounded-2xl shadow-xs border border-slate-200 flex flex-col justify-between hover:border-[#125B50]/50 hover:shadow-md transition-all"
    >
      <div className="space-y-2.5">
        <div className="flex items-start justify-between gap-2">
          <div>
            <span className="text-[10px] font-bold uppercase text-[#125B50] tracking-wider">{service.category || 'Diagnostic'}</span>
            <h3 className="font-bold text-base text-slate-900">{service.name}</h3>
          </div>
          <span className="px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-800 text-xs font-bold border border-emerald-200">
            {service.cost}
          </span>
        </div>

        <p className="text-xs text-slate-500 leading-snug">{service.description}</p>

        <div className="space-y-1 text-xs text-slate-600 pt-2 border-t border-slate-100 font-medium">
          <div className="flex items-center gap-2">
            <MapPin className="w-3.5 h-3.5 text-[#125B50]" />
            <span>{t('services.floor_level', 'Floor')} {service.floor === 0 ? 'G' : service.floor} · {service.department} ({t('dashboard.room', 'Room')} {service.room})</span>
          </div>
          <div className="flex items-center gap-2">
            <Clock className="w-3.5 h-3.5 text-slate-400" />
            <span>Results in: {service.resultsIn} · {t('services.current_wait', 'Est. Wait:')} ~{service.estimatedWaitTime}m</span>
          </div>
        </div>
      </div>

      <div className="mt-4 pt-3 border-t border-slate-100 flex gap-2">
        <button
          onClick={handleNavigate}
          className="flex-1 btn-primary text-xs py-2 justify-center font-bold cursor-pointer"
        >
          <Navigation className="w-3.5 h-3.5" /> {t('btn.navigate', 'Navigate to Lab')}
        </button>
      </div>
    </motion.div>
  );
}

function DoctorCard({
  doctor,
  index
}: {
  doctor: Doctor;
  index: number;
}) {
  const navigate = useNavigate();
  const { t } = useLanguageStore();

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: index * 0.02 }}
      className="card bg-white p-5 rounded-2xl shadow-xs border border-slate-200 flex flex-col justify-between hover:border-[#125B50]/50 hover:shadow-md transition-all"
    >
      <div className="space-y-3">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-full bg-[#125B50] text-white flex items-center justify-center font-bold text-xs flex-shrink-0">
            {doctor.name.replace('Dr. ', '').split(' ').map(n => n[0]).join('')}
          </div>
          <div>
            <h3 className="font-bold text-sm text-slate-900">{doctor.name}</h3>
            <div className="text-xs font-semibold text-[#125B50]">{doctor.specialization}</div>
            <div className="text-[11px] text-slate-500">{doctor.qualifications} · {doctor.experience} {t('dashboard.years_exp', 'yrs exp')}</div>
          </div>
        </div>

        <div className="space-y-1 text-xs text-slate-600 pt-2 border-t border-slate-100 font-medium">
          <div className="flex items-center gap-2">
            <MapPin className="w-3.5 h-3.5 text-[#125B50]" />
            <span>{t('dashboard.room', 'Room')} {doctor.room} ({t('dashboard.floor', 'Floor')} {doctor.floor === 0 ? 'G' : doctor.floor})</span>
          </div>
          <div className="flex items-center gap-2">
            <Calendar className="w-3.5 h-3.5 text-slate-400" />
            <span>Consultation Fee: ₹{doctor.consultationFee}</span>
          </div>
        </div>
      </div>

      <div className="mt-4 pt-3 border-t border-slate-100 flex gap-2">
        <button
          onClick={() => navigate(`/appointments?doctorId=${doctor.id}`)}
          className="flex-1 btn-primary text-xs py-2 justify-center font-bold cursor-pointer"
        >
          {t('dashboard.book_visit', 'Book Consultation')}
        </button>
      </div>
    </motion.div>
  );
}

export default function ServicesPage() {
  const [activeTab, setActiveTab] = useState<Tab>('departments');
  const [search, setSearch] = useState('');
  const [departments, setDepartments] = useState<Department[]>([]);
  const [services, setServices] = useState<Service[]>([]);
  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [loading, setLoading] = useState(true);
  const { t } = useLanguageStore();

  // Real-time hospital timezone tracker (updates every second with auto cleanup)
  const hospitalTime = useHospitalTime(1000);

  useEffect(() => {
    Promise.all([getDepartments(), getServices(), getDoctors()])
      .then(([dRes, sRes, docRes]) => {
        setDepartments(dRes.departments || []);
        setServices(sRes.services || []);
        setDoctors(docRes.doctors || []);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const filteredDepts = departments.filter(d =>
    d.name.toLowerCase().includes(search.toLowerCase()) ||
    d.description?.toLowerCase().includes(search.toLowerCase())
  );

  const filteredServices = services.filter(s =>
    s.name.toLowerCase().includes(search.toLowerCase()) ||
    s.department.toLowerCase().includes(search.toLowerCase())
  );

  const filteredDoctors = doctors.filter(doc =>
    doc.name.toLowerCase().includes(search.toLowerCase()) ||
    doc.specialization.toLowerCase().includes(search.toLowerCase()) ||
    doc.department.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="min-h-screen bg-[#F4F7F6] p-4 sm:p-6 lg:p-8 space-y-6 max-w-6xl mx-auto text-slate-900">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#125B50] flex items-center justify-center text-white shadow-xs">
              <Building2 className="w-5 h-5" />
            </div>
            <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight">
              {t('services.title', 'Hospital Directory & Clinics')}
            </h1>
          </div>
          <p className="text-xs text-slate-500 font-medium mt-1 flex flex-wrap items-center gap-1.5">
            <span>{t('services.subtitle', 'NovaCare Multifloor Departments, Diagnostic Labs, and Specialists Directory')}</span>
            <span>·</span>
            <span className="inline-flex items-center gap-1 font-mono text-[11px] text-[#125B50] font-bold bg-teal-50 px-2 py-0.5 rounded-md border border-teal-200">
              <Clock className="w-3 h-3" />
              Hospital Time (IST): {hospitalTime.formattedTime}
            </span>
          </p>
        </div>

        {/* Tab Controls */}
        <div className="flex items-center gap-1.5 p-1 bg-slate-200/70 rounded-xl text-xs font-bold self-start sm:self-auto">
          <button
            onClick={() => setActiveTab('departments')}
            className={`px-4 py-2 rounded-lg transition-all cursor-pointer ${
              activeTab === 'departments' ? 'bg-white text-[#125B50] shadow-sm font-extrabold' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {t('services.tab_departments', 'Departments')} ({departments.length})
          </button>
          <button
            onClick={() => setActiveTab('services')}
            className={`px-4 py-2 rounded-lg transition-all cursor-pointer ${
              activeTab === 'services' ? 'bg-white text-[#125B50] shadow-sm font-extrabold' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {t('services.tab_services', 'Diagnostic Tests')} ({services.length})
          </button>
          <button
            onClick={() => setActiveTab('doctors')}
            className={`px-4 py-2 rounded-lg transition-all cursor-pointer ${
              activeTab === 'doctors' ? 'bg-white text-[#125B50] shadow-sm font-extrabold' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {t('services.tab_doctors', 'Doctors')} ({doctors.length})
          </button>
        </div>
      </div>

      {/* Search Filter Bar */}
      <div className="relative">
        <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
        <input
          type="text"
          value={search}
          onChange={e => setSearch(e.target.value)}
          placeholder={t('services.search_placeholder', `Search ${activeTab}...`)}
          className="input-base text-xs pl-10"
        />
      </div>

      {/* Content Grid */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {[1, 2, 3, 4, 5, 6].map(i => (
            <div key={i} className="card bg-white animate-pulse h-44 rounded-2xl border border-slate-200" />
          ))}
        </div>
      ) : activeTab === 'departments' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredDepts.map((dept, i) => (
            <DeptCard
              key={dept.id}
              dept={dept}
              index={i}
              queueData={{}}
              doctors={doctors}
            />
          ))}
        </div>
      ) : activeTab === 'services' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredServices.map((service, i) => (
            <ServiceCard key={service.id} service={service} index={i} />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredDoctors.map((doc, i) => (
            <DoctorCard key={doc.id} doctor={doc} index={i} />
          ))}
        </div>
      )}
    </div>
  );
}
