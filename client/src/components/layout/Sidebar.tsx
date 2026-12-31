import React from 'react';
import { NavLink, useNavigate, useLocation } from 'react-router-dom';
import {
  LayoutGrid, FileText, Calendar, Users, Clock,
  MessageSquare, Map, Settings, LogOut, ShieldAlert, Compass,
  Activity, Stethoscope, UserCheck
} from 'lucide-react';
import toast from 'react-hot-toast';
import { useAgentStore } from '../../store/agentStore';
import { useAuthStore } from '../../store/authStore';
import { useLanguageStore } from '../../store/languageStore';
import LanguageSelector from './LanguageSelector';
import ProfileModal from '../patient/ProfileModal';

export default function Sidebar() {
  const { sidebarOpen, setSidebarOpen, setEmergencyMode } = useAgentStore();
  const { user, logout } = useAuthStore();
  const { t } = useLanguageStore();
  const navigate = useNavigate();
  const location = useLocation();
  const [profileOpen, setProfileOpen] = React.useState(false);

  const isDoctor = user?.role === 'doctor';
  const isAdmin = user?.role === 'admin' && user?.email?.trim().toLowerCase() === 'yakshmahida2510@gmail.com';
  const isPatient = user?.role === 'patient' || isAdmin;

  const navItems = [
    ...(isPatient || isAdmin ? [{ path: '/assistant', label: t('nav.dashboard', 'Dashboard'), icon: LayoutGrid, count: undefined }] : []),
    ...(isDoctor || isAdmin ? [
      { path: '/doctor', label: t('nav.doctor_portal', 'Doctor Portal'), icon: Stethoscope, count: undefined },
      { path: '/patients', label: t('nav.patients', 'Patient Management'), icon: UserCheck, count: undefined }
    ] : []),
    ...(isDoctor ? [{ path: '/assistant', label: t('nav.assistant', 'NOVA Assistant'), icon: MessageSquare, count: undefined }] : []),
    { path: '/appointments', label: t('nav.appointments', 'Appointments'), icon: Calendar, count: undefined },
    { path: '/reports', label: isDoctor ? t('nav.clinical_inbox', 'Shared Reports') : t('nav.records', 'Medical Records'), icon: FileText, count: undefined },
    ...(isPatient || isAdmin ? [{ path: '/journey', label: t('nav.journey', 'Patient Journey'), icon: Activity, count: undefined }] : []),
    { path: '/services', label: t('nav.doctors', 'Doctors & Clinics'), icon: Stethoscope, count: undefined },
    { path: '/map', label: t('nav.maps', 'Hospital Floor Maps'), icon: Map, count: undefined },
    ...(isAdmin ? [{ path: '/security-audit', label: t('nav.security', 'Security & RBAC'), icon: Users, count: undefined }] : []),
  ];

  const handleLogout = () => {
    logout();
    toast.success('Signed out successfully');
    navigate('/login');
    setSidebarOpen(false);
  };

  return (
    <>
      {/* Mobile backdrop */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 bg-black/60 backdrop-blur-xs z-40 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Pitch Black Sidebar Container */}
      <aside className={`fixed top-0 left-0 h-screen z-50 flex flex-col justify-between overflow-y-auto transition-all duration-300 bg-[#0A0E11] text-[#94A3B8] border-r border-[#151C22] w-64 lg:translate-x-0 ${
        sidebarOpen ? 'translate-x-0 shadow-2xl' : '-translate-x-full lg:translate-x-0'
      }`}>
        {/* Top Header & Navigation */}
        <div className="p-4 space-y-4">
          {/* Brand Logo [+] MediGuide AI */}
          <div className="flex items-center gap-2.5 px-2 pt-2 cursor-pointer" onClick={() => navigate('/')}>
            <div className="w-8 h-8 rounded-xl bg-white text-[#125B50] flex items-center justify-center font-extrabold text-base shadow-sm">
              <Compass className="w-5 h-5 text-[#125B50]" />
            </div>
            <div>
              <span className="text-lg font-extrabold tracking-tight text-white font-sans block leading-tight">
                {t('header.system_title', 'MediGuide AI')}
              </span>
              <span className="text-[10px] text-teal-400 font-bold uppercase tracking-wider">
                {t('header.hospital_name', 'NovaCare Hospital')}
              </span>
            </div>
          </div>

          {/* Prominent Language Selector in Sidebar */}
          <div className="px-2 pt-1">
            <LanguageSelector variant="sidebar" />
          </div>

          {/* Navigation Links */}
          <nav className="space-y-1.5 pt-1">
            {navItems.map(({ path, label, icon: Icon, count }) => {
              const isActive = location.pathname === path || (path === '/assistant' && location.pathname === '/');
              return (
                <NavLink
                  key={path}
                  to={path}
                  onClick={() => setSidebarOpen(false)}
                  className={`flex items-center justify-between px-4 py-3 rounded-2xl text-xs font-bold transition-all ${
                    isActive
                      ? 'bg-white text-[#125B50] shadow-md shadow-black/20 font-extrabold'
                      : 'text-[#8594A6] hover:text-white hover:bg-[#151D24]'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <Icon className={`w-4 h-4 ${isActive ? 'text-[#125B50]' : 'text-[#8594A6]'}`} />
                    <span>{label}</span>
                  </div>

                  {count !== undefined && (
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                      isActive ? 'bg-[#125B50] text-white' : 'bg-[#1F2937] text-slate-300'
                    }`}>
                      {count}
                    </span>
                  )}
                </NavLink>
              );
            })}
          </nav>
        </div>

        {/* Bottom Actions: Emergency CTA & Settings */}
        <div className="p-4 space-y-4">
          {/* Emergency Card */}
          <div className="p-3.5 rounded-2xl bg-gradient-to-br from-rose-950/80 to-rose-900/50 border border-rose-800/40 text-white space-y-2.5 shadow-lg">
            <div className="flex items-center gap-2">
              <div className="w-6 h-6 rounded-lg bg-rose-600 flex items-center justify-center text-white font-bold flex-shrink-0 animate-pulse">
                <ShieldAlert className="w-3.5 h-3.5" />
              </div>
              <div>
                <h4 className="text-xs font-extrabold text-white leading-tight">{t('emergency.title', '24/7 Trauma Emergency')}</h4>
                <p className="text-[10px] text-rose-300 font-medium">{t('emergency.subtitle', 'Instant Priority Wayfinding')}</p>
              </div>
            </div>
            <button
              onClick={() => {
                setEmergencyMode(true);
                navigate('/assistant', { state: { initialMessage: 'EMERGENCY: I need urgent medical trauma assistance immediately!' } });
                setSidebarOpen(false);
              }}
              className="w-full py-2 px-3 bg-white hover:bg-slate-100 text-rose-600 font-extrabold text-xs rounded-xl shadow-sm transition-all"
            >
              {t('emergency.button', 'Open Emergency Route')}
            </button>
          </div>

          {/* Settings & Log Out */}
          <div className="space-y-1 pt-1 border-t border-[#182028] text-xs font-semibold">
            {isPatient && (
              <button
                onClick={() => {
                  setProfileOpen(true);
                  setSidebarOpen(false);
                }}
                className="w-full flex items-center gap-3 px-3 py-2 text-[#8594A6] hover:text-white hover:bg-[#151D24] rounded-xl transition-all cursor-pointer"
              >
                <Users className="w-4 h-4" />
                <span>{t('nav.profile', 'My Profile')}</span>
              </button>
            )}
            {isAdmin && (
              <button
                onClick={() => navigate('/admin')}
                className="w-full flex items-center gap-3 px-3 py-2 text-[#8594A6] hover:text-white hover:bg-[#151D24] rounded-xl transition-all"
              >
                <Settings className="w-4 h-4" />
                <span>{t('nav.admin', 'Hospital Admin')}</span>
              </button>
            )}
            <button
              onClick={handleLogout}
              className="w-full flex items-center gap-3 px-3 py-2 text-[#8594A6] hover:text-rose-400 hover:bg-[#151D24] rounded-xl transition-all"
            >
              <LogOut className="w-4 h-4" />
              <span>{t('nav.signout', 'Sign Out')}</span>
            </button>
          </div>
        </div>
      </aside>
      <ProfileModal open={profileOpen} onClose={() => setProfileOpen(false)} />
    </>
  );
}

export function MobileTopBar() {
  const { setSidebarOpen } = useAgentStore();
  const { t } = useLanguageStore();
  const navigate = useNavigate();

  return (
    <div className="lg:hidden fixed top-0 left-0 right-0 h-14 bg-[#0A0E11] text-white z-40 flex items-center justify-between px-4 border-b border-[#151C22]">
      <div className="flex items-center gap-2.5 cursor-pointer" onClick={() => navigate('/')}>
        <div className="w-7 h-7 rounded-lg bg-white text-[#125B50] flex items-center justify-center font-black text-sm">
          <Compass className="w-4 h-4 text-[#125B50]" />
        </div>
        <div>
          <span className="font-extrabold text-sm block leading-tight">{t('header.system_title', 'MediGuide AI')}</span>
          <span className="text-[9px] text-teal-400 font-bold">{t('header.hospital_name', 'NovaCare Hospital')}</span>
        </div>
      </div>
      <div className="flex items-center gap-2">
        <LanguageSelector variant="compact" />
        <button
          onClick={() => setSidebarOpen(true)}
          className="p-2 rounded-lg bg-[#151D24] text-slate-300"
          title="Open Menu"
        >
          <LayoutGrid className="w-5 h-5" />
        </button>
      </div>
    </div>
  );
}
