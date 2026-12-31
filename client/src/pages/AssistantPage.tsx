import React, { useEffect, useState, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Search, Bell, ChevronRight, Calendar as CalendarIcon, Clock,
  FileText, MessageSquare, Pill, Stethoscope, ChevronLeft,
  Navigation, Bot, Send, Volume2, VolumeX, X, CheckCircle2,
  AlertTriangle, MapPin, Building2, User, Activity, Compass,
  Accessibility, Phone, ShieldCheck, ArrowRight, FileCheck,
  Check, Mic, MicOff, Sparkles, Footprints, AlertCircle, RefreshCw
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { useAuthStore } from '../store/authStore';
import { useAgentStore } from '../store/agentStore';
import {
  sendMessage,
  getAppointments,
  getPatientReports,
  getDoctors,
  getDepartments,
  getPatientJourney,
  checkInJourneyStep
} from '../lib/api';
import type { Appointment, Doctor, Department, MedicalReport, PatientJourneyData } from '../types';
import ChatMessages from '../components/chat/ChatMessages';
import ChatInput from '../components/chat/ChatInput';
import SuggestedPrompts from '../components/chat/SuggestedPrompts';
import { speakText, stopSpeaking, isSpeechSynthesisSupported } from '../lib/speech';
import { useLanguageStore } from '../store/languageStore';
import FemaleAvatar, { type AssistantState } from '../components/chat/FemaleAvatar';
import LiveTranslationModal from '../components/chat/LiveTranslationModal';
import LanguageSelector from '../components/layout/LanguageSelector';
import { Languages } from 'lucide-react';

// Circular SVG Progress Ring component matching design
function ProgressRing({
  radius = 24,
  stroke = 4,
  progress = 68,
  color = '#125B50',
  label
}: {
  radius?: number;
  stroke?: number;
  progress?: number;
  color?: string;
  label?: string;
}) {
  const normalizedRadius = radius - stroke * 2;
  const circumference = normalizedRadius * 2 * Math.PI;
  const strokeDashoffset = circumference - (progress / 100) * circumference;

  return (
    <div className="relative inline-flex items-center justify-center flex-shrink-0">
      <svg height={radius * 2} width={radius * 2} className="transform -rotate-90">
        <circle
          stroke="#E2E8F0"
          fill="transparent"
          strokeWidth={stroke}
          r={normalizedRadius}
          cx={radius}
          cy={radius}
        />
        <circle
          stroke={color}
          fill="transparent"
          strokeWidth={stroke}
          strokeDasharray={`${circumference} ${circumference}`}
          style={{ strokeDashoffset }}
          strokeLinecap="round"
          r={normalizedRadius}
          cx={radius}
          cy={radius}
          className="transition-all duration-700 ease-out"
        />
      </svg>
      <span className="absolute text-[10px] font-extrabold text-slate-800">
        {label || `${progress}%`}
      </span>
    </div>
  );
}

export default function AssistantPage() {
  const { user } = useAuthStore();
  const navigate = useNavigate();

  const {
    messages, addMessage, clearSession,
    sessionId, setSessionId,
    setNavigationPlan, navigationPlan,
    accessibilityMode, setAccessibilityMode,
    setEmergencyMode, setActiveFloor, setHighlightedDepartment
  } = useAgentStore();

  const patientName = user?.name || 'Rahul Sharma';
  const patientId = user?.patientId || 'DEMO_PATIENT';

  // Live Hospital State
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [reports, setReports] = useState<MedicalReport[]>([]);
  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [journeyData, setJourneyData] = useState<PatientJourneyData | null>(null);
  const [loading, setLoading] = useState(true);

  const { language, t } = useLanguageStore();

  // UI State
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCalendarDay, setSelectedCalendarDay] = useState<number>(27);
  const [showChatModal, setShowChatModal] = useState(false);
  const [showLiveTranslation, setShowLiveTranslation] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [autoSpeak, setAutoSpeak] = useState(true);
  const [avatarState, setAvatarState] = useState<AssistantState>('idle');
  const [checkingIn, setCheckingIn] = useState(false);

  const loadHospitalData = React.useCallback(async () => {
    setLoading(true);
    try {
      const [aptRes, repRes, docRes, deptRes, jourRes] = await Promise.all([
        getAppointments().catch(() => ({ appointments: [] })),
        getPatientReports(patientId).catch(() => ({ reports: [] })),
        getDoctors().catch(() => ({ doctors: [] })),
        getDepartments().catch(() => ({ departments: [] })),
        getPatientJourney(patientId).catch(() => ({ success: false, journey: null }))
      ]);

      setAppointments(aptRes.appointments || []);
      setReports(repRes.reports || []);
      setDoctors(docRes.doctors || []);
      setDepartments(deptRes.departments || []);
      if (jourRes.success && jourRes.journey) {
        setJourneyData(jourRes.journey);
      }
    } catch (err) {
      console.error('Failed to load hospital data:', err);
    } finally {
      setLoading(false);
    }
  }, [patientId]);

  useEffect(() => {
    loadHospitalData();
  }, [loadHospitalData]);

  const handleSend = async (content: string) => {
    if (!content.trim() || isLoading) return;

    addMessage({
      role: 'user',
      content: content.trim(),
      timestamp: new Date().toISOString(),
    });

    setIsLoading(true);
    setAvatarState('thinking');

    try {
      const res = await sendMessage(content.trim(), sessionId || null, accessibilityMode, language);

      if (res.sessionId) {
        setSessionId(res.sessionId);
      }

      const agentData = res.response;
      if (agentData?.navigationPlan) {
        setNavigationPlan(agentData.navigationPlan);
      }

      addMessage({
        role: 'assistant',
        content: agentData?.message || 'I am ready to help you navigate NovaCare Hospital.',
        timestamp: new Date().toISOString(),
        navigationPlan: agentData?.navigationPlan,
        emergencyMode: agentData?.emergencyMode,
      });

      if (autoSpeak && agentData?.message) {
        setAvatarState('speaking');
        speakText(agentData.message, {
          languageCode: language,
          onEnd: () => setAvatarState('idle'),
          onError: () => setAvatarState('idle')
        });
      } else {
        setAvatarState('idle');
      }
    } catch {
      addMessage({
        role: 'assistant',
        content: t('assistant.network_error', 'Unable to connect to hospital navigation server. Please check your network.'),
        timestamp: new Date().toISOString(),
      });
      setAvatarState('idle');
    } finally {
      setIsLoading(false);
    }
  };

  const handleCheckInCurrentMilestone = async () => {
    const currentStep = journeyData?.steps?.find(s => s.status === 'current');
    if (!currentStep) return;

    setCheckingIn(true);
    try {
      const res = await checkInJourneyStep(currentStep.id, patientId);
      if (res.success && res.journey) {
        setJourneyData(res.journey);
        toast.success(`✓ ${t('dashboard.checked_in', 'Checked in at')} ${currentStep.title} (${res.checkedInAt})`);
      }
    } catch {
      toast.error(t('dashboard.check_in_failed', 'Check-in failed. Please try again.'));
    } finally {
      setCheckingIn(false);
    }
  };

  const nextAppointment = appointments.find(a => a.status !== 'Cancelled') || appointments[0];
  const activeJourneyStep = journeyData?.steps?.find(s => s.status === 'current') || journeyData?.steps?.[0];
  const completedStepsCount = journeyData?.steps?.filter(s => s.status === 'completed').length || 1;
  const totalStepsCount = journeyData?.steps?.length || 5;

  return (
    <div className="min-h-screen bg-[#F4F7F6] p-4 sm:p-6 lg:p-8 space-y-6 max-w-[1600px] mx-auto text-slate-900 font-sans">
      {/* ─────────────────────────────────────────────────────────────────────────
          1. TOP HEADER (Greeting + Search Bar + Quick Actions)
         ───────────────────────────────────────────────────────────────────────── */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900">
              {t('header.hello', 'Hello,')} {patientName} <span className="text-2xl">👋</span>
            </h1>
            <span className="px-2.5 py-0.5 rounded-full bg-[#E0ECDE] text-[#125B50] text-[10px] font-black uppercase tracking-wider">
              {t('header.patient_id', 'Patient ID:')} {patientId}
            </span>
          </div>
          <p className="text-xs text-slate-500 font-medium mt-1">
            {t('header.hospital_name', 'NovaCare Hospital')} · {t('header.subtitle', 'Turn-by-Turn Wayfinding & Live Clinical Queue')}
          </p>
        </div>

        <div className="flex items-center gap-3 self-start md:self-auto flex-wrap">
          {/* Quick Search Input */}
          <div className="relative w-64 sm:w-80">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
            <input
              type="text"
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              placeholder={t('dashboard.search_placeholder', "Search hospital departments, doctors, test preps, or counters...")}
              className="w-full pl-10 pr-4 py-2 bg-white rounded-2xl border border-slate-200 text-xs font-semibold focus:outline-none focus:border-[#125B50] shadow-xs"
              onKeyDown={e => {
                if (e.key === 'Enter' && searchQuery.trim()) {
                  handleSend(searchQuery);
                  setShowChatModal(true);
                }
              }}
            />
          </div>

          {/* Wheelchair / Accessibility Mode Toggle */}
          <button
            onClick={() => {
              const newMode = accessibilityMode === 'wheelchair' ? 'standard' : 'wheelchair';
              setAccessibilityMode(newMode);
              toast.success(`Routing mode: ${newMode === 'wheelchair' ? '♿ Wheelchair (Elevators only)' : 'Standard (Stairs & Elevators)'}`);
            }}
            className={`px-3 py-2 rounded-2xl border text-xs font-bold flex items-center gap-1.5 transition-all shadow-xs cursor-pointer ${
              accessibilityMode === 'wheelchair'
                ? 'bg-[#125B50] text-white border-[#125B50]'
                : 'bg-white text-slate-700 border-slate-200 hover:border-[#125B50]'
            }`}
            title="Toggle Wheelchair / Elevator Accessible Routes"
          >
            <Accessibility className="w-4 h-4" />
            <span className="hidden sm:inline">
              {accessibilityMode === 'wheelchair' ? t('dashboard.wheelchair_on', 'Wheelchair: ON') : t('dashboard.wheelchair', 'Wheelchair')}
            </span>
          </button>

          {/* Live Translation Button */}
          <button
            onClick={() => setShowLiveTranslation(true)}
            className="px-3 py-2 rounded-2xl border bg-blue-50 text-blue-700 border-blue-200 text-xs font-extrabold flex items-center gap-1.5 transition-all shadow-xs hover:bg-blue-100 cursor-pointer"
            title="Live Doctor ↔ Patient Translation"
          >
            <Languages className="w-4 h-4 text-blue-600" />
            <span className="hidden sm:inline">{t('nav.live_translation', 'Live Translation')}</span>
          </button>

          {/* Language Selector Dropdown */}
          <LanguageSelector variant="header" />

          {/* Notification Bell */}
          <button
            onClick={() => navigate('/appointments')}
            className="w-10 h-10 rounded-2xl bg-white border border-slate-200 flex items-center justify-center text-slate-600 hover:text-slate-900 shadow-xs relative cursor-pointer"
            title={t('header.scheduled_visits', 'Scheduled visits')}
          >
            <Bell className="w-4 h-4" />
            {appointments.length > 0 && (
              <span className="w-2 h-2 rounded-full bg-[#E58525] absolute top-2.5 right-2.5" />
            )}
          </button>

          {/* User Profile Avatar */}
          <div
            onClick={() => navigate('/appointments')}
            className="w-10 h-10 rounded-2xl bg-[#125B50] text-white flex items-center justify-center font-black text-xs shadow-xs cursor-pointer border-2 border-white"
          >
            {patientName.split(' ').map(n => n[0]).join('')}
          </div>
        </div>
      </div>

      {/* ─────────────────────────────────────────────────────────────────────────
          2. MAIN GRID (Left 8 cols + Right 4 cols)
         ───────────────────────────────────────────────────────────────────────── */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* LEFT 8 COLUMNS */}
        <div className="xl:col-span-8 space-y-6">
          {/* Dual Top Hero Banners */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-5">
            {/* Banner 1: Teal Welcome & Fast Navigation Banner (7 cols) */}
            <div className="md:col-span-7 teal-hero-banner p-6 sm:p-7 flex flex-col justify-between shadow-lg relative min-h-[200px]">
              <div className="relative z-10 space-y-2 max-w-md">
                <div className="flex items-center gap-2">
                  <span className="px-2.5 py-0.5 rounded-full bg-white/20 backdrop-blur-xs text-[10px] font-black uppercase text-teal-100 border border-white/20">
                    {t('dashboard.indoor_gps', 'Live Indoor GPS')}
                  </span>
                  <span className="text-teal-200 text-xs font-semibold">{t('header.hospital_name', 'NovaCare Hospital')}</span>
                </div>
                <h2 className="text-xl sm:text-2xl font-extrabold text-white leading-tight">
                  {t('dashboard.welcome_card_title', 'Welcome to Patient Care & AI Wayfinding Portal')} ☺️
                </h2>
                <p className="text-xs text-teal-100 font-medium leading-relaxed">
                  {t('dashboard.welcome_card_desc', 'Real-time turn-by-turn hospital routing, appointment token queue sync, and diagnostic records sharing.')}
                </p>
              </div>

              <div className="relative z-10 flex items-center gap-3 pt-4">
                <button
                  onClick={() => setShowChatModal(true)}
                  className="btn-banner-light text-xs font-bold flex items-center gap-2 shadow-xs cursor-pointer"
                >
                  <Navigation className="w-3.5 h-3.5" />
                  <span>{t('dashboard.start_live_nav', 'Start Live Wayfinding')}</span>
                </button>
                <button
                  onClick={() => navigate('/appointments')}
                  className="btn-banner-light text-xs font-bold bg-white/10 cursor-pointer"
                >
                  <CalendarIcon className="w-3.5 h-3.5" />
                  <span>{t('dashboard.book_consultation', 'Book Consultation')}</span>
                </button>
              </div>

              {/* Graphical Decoration */}
              <div className="absolute right-3 bottom-2 opacity-90 pointer-events-none hidden sm:block">
                <div className="w-24 h-24 rounded-2xl bg-white/10 backdrop-blur-xs border border-white/20 p-2 transform rotate-6 shadow-xl flex items-center justify-center">
                  <Compass className="w-12 h-12 text-white/90" />
                </div>
              </div>
            </div>

            {/* Banner 2: Live Hospital Queue & Telemetry Status (5 cols) */}
            <div className="md:col-span-5 dark-teal-widget p-6 flex flex-col justify-between shadow-lg relative min-h-[200px]">
              <div className="space-y-1">
                <div className="text-[10px] font-black uppercase text-teal-300 tracking-wider">
                  {t('dashboard.hospital_status', 'Hospital Status')}
                </div>
                <h3 className="text-base font-extrabold text-white">
                  {t('dashboard.live_queue_vitals', 'Live Clinical Queue & Vitals')}
                </h3>
              </div>

              <div className="flex items-center justify-between gap-2 pt-2">
                <div className="space-y-2 text-[11px] font-semibold text-teal-100">
                  <div className="flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                    <span>{t('dashboard.est_queue_wait', 'Est. Queue Wait:')} <strong>~{nextAppointment?.estimatedDelay || 12} min</strong></span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-teal-300" />
                    <span>{t('dashboard.active_token', 'Active Token:')} <strong>#{nextAppointment?.tokenNumber || 'C-42'}</strong></span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-cyan-300" />
                    <span>{t('dashboard.transit_mode', 'Transit Mode:')} <strong>{accessibilityMode === 'wheelchair' ? t('dashboard.elevators_only', 'Elevators Only') : t('dashboard.stairs_lifts', 'Stairs + Lifts')}</strong></span>
                  </div>
                </div>

                {/* Status Ring / Icon */}
                <div className="relative w-20 h-20 flex items-center justify-center flex-shrink-0">
                  <div className="w-16 h-16 rounded-full border-4 border-teal-400/40 border-t-teal-300 flex flex-col items-center justify-center text-center shadow-inner">
                    <Activity className="w-5 h-5 text-teal-200" />
                    <span className="text-[9px] font-bold text-teal-100 mt-0.5">
                      {t('dashboard.optimal', 'Optimal')}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Row 2: 4 Circular Radial KPI Metric Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            {/* Card 1: Queue Wait Delay */}
            <div
              onClick={() => navigate('/appointments')}
              className="dash-card flex items-center justify-between p-4 bg-white cursor-pointer hover:border-[#125B50] transition-all"
            >
              <div>
                <div className="text-[11px] font-bold text-slate-400">{t('dashboard.queue_delay', 'Queue Delay')}</div>
                <div className="text-lg font-black text-slate-900 mt-0.5">~12 min</div>
                <div className="text-[10px] text-emerald-600 font-bold">4 {t('dashboard.patients_ahead', 'Patients Ahead')}</div>
              </div>
              <ProgressRing progress={75} color="#06B6D4" label="75%" />
            </div>

            {/* Card 2: Journey Milestone Progress */}
            <div
              onClick={() => navigate('/journey')}
              className="dash-card flex items-center justify-between p-4 bg-white cursor-pointer hover:border-[#125B50] transition-all"
            >
              <div>
                <div className="text-[11px] font-bold text-slate-400">{t('dashboard.milestone', 'Milestone')}</div>
                <div className="text-lg font-black text-slate-900 mt-0.5">{t('dashboard.step', 'Step')} {completedStepsCount + 1}/{totalStepsCount}</div>
                <div className="text-[10px] text-slate-500 font-semibold truncate max-w-[80px]">
                  {activeJourneyStep?.title || 'Counter R1'}
                </div>
              </div>
              <ProgressRing progress={Math.round((completedStepsCount / totalStepsCount) * 100)} color="#125B50" />
            </div>

            {/* Card 3: Medical Reports */}
            <div
              onClick={() => navigate('/reports')}
              className="dash-card flex items-center justify-between p-4 bg-white cursor-pointer hover:border-[#125B50] transition-all"
            >
              <div>
                <div className="text-[11px] font-bold text-slate-400">{t('dashboard.lab_records', 'Lab Records')}</div>
                <div className="text-lg font-black text-slate-900 mt-0.5">
                  {reports.length > 0 ? `${reports.length} ${t('dashboard.verified_count', 'Verified')}` : `3 ${t('dashboard.verified_count', 'Verified')}`}
                </div>
                <div className="text-[10px] text-slate-400 font-semibold">CBC · MRI · Lipid</div>
              </div>
              <ProgressRing progress={85} color="#3B82F6" label="85%" />
            </div>

            {/* Card 4: Hospital Flow / Vitals */}
            <div
              onClick={() => navigate('/services')}
              className="dash-card flex items-center justify-between p-4 bg-white cursor-pointer hover:border-[#125B50] transition-all"
            >
              <div>
                <div className="text-[11px] font-bold text-slate-400">{t('dashboard.opd_clinics', 'OPD Clinics')}</div>
                <div className="text-lg font-black text-slate-900 mt-0.5">14 {t('dashboard.open_count', 'Open')}</div>
                <div className="text-[10px] text-slate-400 font-semibold">{t('dashboard.floor', 'Floor')} G – 4</div>
              </div>
              <ProgressRing progress={92} color="#EAB308" label="92%" />
            </div>
          </div>

          {/* Row 3: Attending Doctors & Specialist Clinics Table */}
          <div className="dash-card bg-white p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-extrabold text-slate-900">{t('dashboard.attending_doctors', 'Attending Specialist Doctors & Clinics')}</h3>
                <p className="text-[11px] text-slate-500 font-medium">{t('dashboard.attending_subtitle', 'NovaCare Outpatient Consultations & Clinical Hours')}</p>
              </div>
              <button
                onClick={() => navigate('/services')}
                className="text-xs font-bold text-[#125B50] hover:underline flex items-center gap-0.5 cursor-pointer"
              >
                <span>{t('dashboard.see_all_doctors', 'See All Doctors')}</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead>
                  <tr className="text-slate-400 font-bold border-b border-slate-100">
                    <th className="pb-3 font-semibold">{t('dashboard.th_doctor', 'Doctor Name')}</th>
                    <th className="pb-3 font-semibold">{t('dashboard.th_specialty', 'Specialization / Department')}</th>
                    <th className="pb-3 font-semibold">{t('dashboard.th_status', 'Status / Clinic')}</th>
                    <th className="pb-3 font-semibold">{t('dashboard.th_location', 'Location')}</th>
                    <th className="pb-3 font-semibold text-right">{t('dashboard.th_action', 'Consultation Action')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-medium text-slate-700">
                  {doctors.slice(0, 3).map((doc, idx) => (
                    <tr key={doc.id || idx} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-3 flex items-center gap-3">
                        <div className="w-9 h-9 rounded-full bg-[#125B50] text-white flex items-center justify-center font-extrabold text-xs shadow-xs">
                          {doc.name.replace('Dr. ', '').split(' ').map(n => n[0]).join('')}
                        </div>
                        <div>
                          <div className="font-bold text-slate-900">{doc.name}</div>
                          <div className="text-[10px] text-slate-400">{doc.qualifications} · {doc.experience} {t('dashboard.years_exp', 'yrs exp')}</div>
                        </div>
                      </td>
                      <td className="py-3 font-bold text-slate-800">{t(`dept.${doc.department}`, doc.specialization)}</td>
                      <td className="py-3">
                        <span className="px-2.5 py-0.5 rounded-md bg-[#E0ECDE] text-[#125B50] text-[10px] font-extrabold border border-[#CDE0C9]">
                          ₹{doc.consultationFee} OPD
                        </span>
                      </td>
                      <td className="py-3 text-slate-500 font-semibold">
                        {t('dashboard.room', 'Room')} {doc.room} ({t('dashboard.floor', 'Floor')} {doc.floor === 0 ? 'G' : doc.floor})
                      </td>
                      <td className="py-3 text-right">
                        <button
                          onClick={() => navigate(`/appointments?doctorId=${doc.id}`)}
                          className="px-3 py-1 bg-[#125B50] hover:bg-[#0E483F] text-white font-bold text-[11px] rounded-lg shadow-xs transition-all cursor-pointer"
                        >
                          {t('dashboard.book_visit', 'Book Visit')}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Row 4: Messages / AI Wayfinding Quick Chat + Monthly Calendar */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-5">
            {/* Live Messages & AI Chat Assistant (6 cols) */}
            <div className="md:col-span-6 dash-card bg-white p-5 space-y-4 flex flex-col justify-between">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-extrabold text-slate-900">
                  {t('dashboard.hospital_comms', 'Hospital Communications')}
                </h3>
                <button
                  onClick={() => setShowChatModal(true)}
                  className="text-xs font-bold text-[#125B50] hover:underline cursor-pointer"
                >
                  {t('dashboard.open_ai_chat', 'Open AI Chat →')}
                </button>
              </div>

              <div className="space-y-3">
                {/* Communication Tile 1 */}
                <div
                  onClick={() => setShowChatModal(true)}
                  className="flex items-center gap-3 p-2.5 rounded-xl hover:bg-slate-50 cursor-pointer transition-colors border border-slate-100"
                >
                  <div className="w-10 h-10 rounded-xl bg-[#125B50] text-white flex items-center justify-center flex-shrink-0">
                    <Bot className="w-5 h-5" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between">
                      <div className="font-bold text-xs text-slate-900">{t('header.system_title', 'MediGuide AI Assistant')}</div>
                      <div className="text-[10px] text-emerald-600 font-bold">{t('dashboard.ai_assistant_online', 'Online')}</div>
                    </div>
                    <div className="text-[11px] text-slate-500 truncate mt-0.5">
                      {t('dashboard.sample_msg1', '"I have prepared your turn-by-turn route to Cardiology Room 305..."')}
                    </div>
                  </div>
                </div>

                {/* Communication Tile 2 */}
                <div
                  onClick={() => navigate('/reports')}
                  className="flex items-center gap-3 p-2.5 rounded-xl hover:bg-slate-50 cursor-pointer transition-colors border border-slate-100"
                >
                  <div className="w-10 h-10 rounded-xl bg-[#E0ECDE] text-[#125B50] flex items-center justify-center flex-shrink-0">
                    <Stethoscope className="w-5 h-5" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between">
                      <div className="font-bold text-xs text-slate-900">Dr. Suresh Kumar (Cardiology)</div>
                      <div className="text-[10px] text-slate-400">08:30 AM</div>
                    </div>
                    <div className="text-[11px] text-slate-500 truncate mt-0.5">
                      {t('dashboard.sample_msg2', '"CBC and Lipid Panel verified. Continue medication and visit counter C1."')}
                    </div>
                  </div>
                </div>
              </div>

              <button
                onClick={() => setShowChatModal(true)}
                className="w-full py-2.5 bg-[#125B50] hover:bg-[#0E483F] text-white font-bold text-xs rounded-xl flex items-center justify-center gap-2 shadow-xs transition-all cursor-pointer"
              >
                <Bot className="w-4 h-4 text-white" />
                <span>{t('dashboard.ask_assistant_btn', 'Ask MediGuide AI Hospital Assistant')}</span>
              </button>
            </div>

            {/* Schedule Mini Calendar (6 cols) */}
            <div className="md:col-span-6 dash-card bg-white p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-extrabold text-slate-900">
                  {t('dashboard.schedule_title', 'Hospital Schedule')}
                </h3>
                <div className="flex items-center gap-2 text-xs font-bold text-slate-600">
                  <span>August 2026</span>
                  <div className="flex items-center gap-1">
                    <button className="p-1 hover:bg-slate-100 rounded-md cursor-pointer">
                      <ChevronLeft className="w-3.5 h-3.5" />
                    </button>
                    <button className="p-1 hover:bg-slate-100 rounded-md cursor-pointer">
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>

              {/* Calendar Grid */}
              <div className="text-center text-xs">
                <div className="grid grid-cols-7 text-[10px] font-bold text-slate-400 pb-2">
                  <span>{t('calendar.mon', 'Mon')}</span>
                  <span>{t('calendar.tue', 'Tue')}</span>
                  <span>{t('calendar.wed', 'Wed')}</span>
                  <span>{t('calendar.thu', 'Thu')}</span>
                  <span>{t('calendar.fri', 'Fri')}</span>
                  <span>{t('calendar.sat', 'Sat')}</span>
                  <span>{t('calendar.sun', 'Sun')}</span>
                </div>

                <div className="grid grid-cols-7 gap-y-2 text-xs font-bold">
                  {[1, 2, 3].map(d => (
                    <span key={d} className="py-1 text-slate-700">{d}</span>
                  ))}

                  {/* Day 4 (Follow-up Checkup) */}
                  <div className="flex flex-col items-center">
                    <span className="w-6 h-6 rounded-full bg-slate-200 text-slate-800 flex items-center justify-center text-xs">
                      4
                    </span>
                  </div>

                  {[5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26].map(d => (
                    <span key={d} className="py-1 text-slate-700">{d}</span>
                  ))}

                  {/* Day 27 (Today's Active Visit) */}
                  <div className="flex flex-col items-center">
                    <span className="w-6 h-6 rounded-full bg-[#125B50] text-white flex items-center justify-center text-xs shadow-sm font-black">
                      27
                    </span>
                    <span className="w-1.5 h-1.5 rounded-full bg-[#125B50] mt-0.5" />
                  </div>

                  {[28, 29, 30, 31].map(d => (
                    <span key={d} className="py-1 text-slate-700">{d}</span>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* RIGHT 4 COLUMNS (Tailored Hospital Widgets) */}
        <div className="xl:col-span-4 space-y-6">
          {/* Virtual Female Assistant Avatar */}
          <FemaleAvatar
            state={avatarState}
            lastMessage={messages.filter(m => m.role === 'assistant').slice(-1)[0]?.content}
            autoSpeak={autoSpeak}
            onToggleAutoSpeak={setAutoSpeak}
          />

          {/* Widget 1: Patient Hospital Visit Timeline */}
          <div className="dash-card bg-white p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-extrabold text-slate-900">
                  {t('dashboard.timeline_title', 'Hospital Visit Timeline')}
                </h3>
                <p className="text-[10px] text-slate-400 font-semibold">
                  {t('dashboard.timeline_subtitle', 'Live Check-in Queue Synchronizer')}
                </p>
              </div>
              <button
                onClick={() => navigate('/journey')}
                className="text-xs font-bold text-[#125B50] hover:underline flex items-center gap-0.5 cursor-pointer"
              >
                <span>{t('common.see_all', 'See All')}</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="space-y-4 pt-1">
              {/* Step 1: Registration Desk */}
              <div className="flex items-start gap-3">
                <div className="flex flex-col items-center">
                  <div className="w-4 h-4 rounded-full bg-[#125B50] text-white flex items-center justify-center mt-0.5">
                    <Check className="w-2.5 h-2.5" />
                  </div>
                  <div className="w-0.5 h-10 bg-[#125B50] my-1" />
                </div>
                <div className="flex-1 flex items-start justify-between">
                  <div>
                    <div className="text-xs font-extrabold text-slate-900">
                      {t('timeline.registration', 'Registration & OPD Card')}
                    </div>
                    <div className="text-[10px] text-slate-400 font-semibold">
                      {t('timeline.ground_floor', 'Ground Floor')} · Counter R1-R8
                    </div>
                  </div>
                  <div className="text-right">
                    <span className="text-[10px] font-bold text-emerald-600">
                      ✓ {t('appointments.status_completed', 'Completed')}
                    </span>
                  </div>
                </div>
              </div>

              {/* Step 2: Department Check-in (Current) */}
              <div className="flex items-start gap-3">
                <div className="flex flex-col items-center">
                  <div className="w-4 h-4 rounded-full border-2 border-[#125B50] bg-white mt-0.5 animate-ping" />
                  <div className="w-0.5 h-10 bg-slate-200 my-1" />
                </div>
                <div className="flex-1 flex items-start justify-between">
                  <div>
                    <div className="text-xs font-extrabold text-[#125B50]">
                      {t('timeline.cardiology_checkin', 'Cardiology Clinic Check-in')}
                    </div>
                    <div className="text-[10px] text-slate-500 font-semibold">
                      {t('dashboard.floor', 'Floor')} 3 · Counter C1
                    </div>
                  </div>
                  <div className="text-right">
                    <button
                      onClick={handleCheckInCurrentMilestone}
                      disabled={checkingIn}
                      className="px-2.5 py-1 bg-[#125B50] text-white rounded-lg text-[10px] font-bold shadow-xs hover:bg-[#0E483F] cursor-pointer"
                    >
                      {checkingIn ? t('dashboard.checking_in', 'Checking...') : t('dashboard.check_in_btn', 'Check In')}
                    </button>
                  </div>
                </div>
              </div>

              {/* Step 3: Doctor Consultation */}
              <div className="flex items-start gap-3">
                <div className="flex flex-col items-center">
                  <div className="w-4 h-4 rounded-full border-2 border-slate-300 bg-white mt-0.5" />
                  <div className="w-0.5 h-10 bg-slate-200 my-1" />
                </div>
                <div className="flex-1 flex items-start justify-between">
                  <div>
                    <div className="text-xs font-extrabold text-slate-900">
                      {t('timeline.dr_consult', 'Dr. Suresh Kumar Consult')}
                    </div>
                    <div className="text-[10px] text-slate-400 font-semibold">
                      {t('dashboard.room', 'Room')} 305 · {t('appointments.token', 'Token #')}C-42
                    </div>
                  </div>
                  <div className="text-right">
                    <span className="text-[10px] font-bold text-slate-400">
                      {t('appointments.tab_upcoming', 'Upcoming')}
                    </span>
                  </div>
                </div>
              </div>

              {/* Step 4: Central Pharmacy */}
              <div className="flex items-start gap-3">
                <div className="flex flex-col items-center">
                  <div className="w-4 h-4 rounded-full border-2 border-slate-300 bg-white mt-0.5" />
                </div>
                <div className="flex-1 flex items-start justify-between">
                  <div>
                    <div className="text-xs font-extrabold text-slate-900">
                      {t('timeline.pharmacy_dispense', 'Central Pharmacy Dispensing')}
                    </div>
                    <div className="text-[10px] text-slate-400 font-semibold">
                      {t('timeline.ground_floor', 'Ground Floor')} · Counter PH1
                    </div>
                  </div>
                  <div className="text-right">
                    <span className="text-[10px] font-bold text-slate-400">
                      {t('appointments.tab_upcoming', 'Upcoming')}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Widget 2: Documents & Verified Diagnostic Records */}
          <div className="dash-card bg-white p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-extrabold text-slate-900">
                  {t('dashboard.verified_records_title', 'Verified Medical Records')}
                </h3>
                <p className="text-[10px] text-slate-400 font-semibold">
                  {t('dashboard.verified_records_subtitle', 'OCR Clinical Parameter Analysis')}
                </p>
              </div>
              <button
                onClick={() => navigate('/reports')}
                className="text-xs font-bold text-[#125B50] hover:underline flex items-center gap-0.5 cursor-pointer"
              >
                <span>{t('common.see_all', 'See All')}</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="space-y-2.5">
              {/* Record 1 */}
              <div
                onClick={() => navigate('/reports')}
                className="flex items-center justify-between p-3 rounded-2xl bg-[#F4F7F6] hover:bg-[#EBF0EE] cursor-pointer transition-colors border border-slate-100"
              >
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-[#125B50] text-white flex items-center justify-center shadow-xs">
                    <FileCheck className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="text-xs font-extrabold text-slate-900">Complete Blood Count (CBC)</div>
                    <div className="text-[10px] text-slate-500 mt-0.5">NovaCare Pathology · Dr. Suresh Kumar</div>
                  </div>
                </div>
                <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[9px] font-bold uppercase">
                  {t('dashboard.verified_count', 'Verified')}
                </span>
              </div>

              {/* Record 2 */}
              <div
                onClick={() => navigate('/reports')}
                className="flex items-center justify-between p-3 rounded-2xl bg-[#F4F7F6] hover:bg-[#EBF0EE] cursor-pointer transition-colors border border-slate-100"
              >
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-[#E0ECDE] text-[#125B50] flex items-center justify-center shadow-xs">
                    <FileText className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="text-xs font-extrabold text-slate-900">Knee Joint MRI Scan</div>
                    <div className="text-[10px] text-slate-500 mt-0.5">Radiology Block · Dr. Rajiv Mehta</div>
                  </div>
                </div>
                <span className="px-2 py-0.5 rounded bg-blue-100 text-blue-800 text-[9px] font-bold uppercase">
                  {t('records.tab_imaging', 'Imaging')}
                </span>
              </div>
            </div>
          </div>

          {/* Widget 3: Prescribed Medications & Diagnostic Labs */}
          <div className="dash-card bg-white p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-extrabold text-slate-900">
                  {t('records.tab_prescriptions', 'Prescriptions & Tests')}
                </h3>
                <p className="text-[10px] text-slate-400 font-semibold">
                  {t('dashboard.pharmacy_lab_orders', 'OPD Pharmacy & Lab Orders')}
                </p>
              </div>
              <button
                onClick={() => navigate('/services')}
                className="text-xs font-bold text-[#125B50] hover:underline flex items-center gap-0.5 cursor-pointer"
              >
                <span>{t('common.see_all', 'See All')}</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="space-y-3">
              {/* Prescription 1 */}
              <div className="flex items-center justify-between p-2.5 rounded-xl hover:bg-slate-50 transition-colors">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
                    <Pill className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="text-xs font-extrabold text-slate-900">Atorvastatin 10mg</div>
                    <div className="text-[10px] text-slate-400 font-semibold">1 Tab after dinner · 30 Days</div>
                  </div>
                </div>
                <span className="text-xs font-extrabold text-[#125B50]">Counter PH1</span>
              </div>

              {/* Prescription 2 */}
              <div className="flex items-center justify-between p-2.5 rounded-xl hover:bg-slate-50 transition-colors">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-teal-50 text-teal-600 flex items-center justify-center">
                    <Activity className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="text-xs font-extrabold text-slate-900">Lipid Profile & HbA1c</div>
                    <div className="text-[10px] text-slate-400 font-semibold">Fasting Specimen (Room G08)</div>
                  </div>
                </div>
                <span className="text-xs font-extrabold text-[#125B50]">Pathology</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* ─────────────────────────────────────────────────────────────────────────
          3. INTERACTIVE AI WAYFINDING MODAL
         ───────────────────────────────────────────────────────────────────────── */}
      <AnimatePresence>
        {showChatModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 16 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 16 }}
              className="w-full max-w-2xl bg-white rounded-3xl shadow-2xl overflow-hidden flex flex-col h-[680px] max-h-[90vh]"
            >
              {/* Modal Header */}
              <div className="px-6 py-4 bg-[#10564C] text-white flex items-center justify-between flex-shrink-0">
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-xl bg-white/20 flex items-center justify-center">
                    <Bot className="w-4 h-4 text-white" />
                  </div>
                  <div>
                    <h3 className="font-extrabold text-sm text-white">
                      {t('dashboard.interactive_modal_title', 'MediGuide AI Hospital Wayfinding Assistant')}
                    </h3>
                    <p className="text-[11px] text-teal-100">
                      {t('dashboard.interactive_modal_desc', 'Live Turn-by-Turn Routing & Consultation Guide')}
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => setShowChatModal(false)}
                  className="p-1.5 rounded-lg text-teal-100 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Chat Messages */}
              <div className="flex-1 overflow-y-auto p-4 space-y-4">
                <ChatMessages
                  messages={messages}
                  isLoading={isLoading}
                  onSuggestionClick={(p) => handleSend(p)}
                />
              </div>

              {/* Suggested Prompts */}
              {messages.length <= 1 && (
                <div className="px-4 pb-2">
                  <SuggestedPrompts onSelectPrompt={(p) => handleSend(p)} />
                </div>
              )}

              {/* Chat Input */}
              <div className="p-4 border-t border-slate-100 bg-slate-50/50 flex-shrink-0">
                <ChatInput onSendMessage={handleSend} isLoading={isLoading} />
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Live Doctor ↔ Patient Translation Modal */}
      <LiveTranslationModal
        isOpen={showLiveTranslation}
        onClose={() => setShowLiveTranslation(false)}
      />
    </div>
  );
}
