import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  Compass, ArrowRight, AlertCircle, Map, Calendar,
  Activity, Search, MessageSquare, Shield, Clock, Users, FileText,
  Stethoscope, CheckCircle2, User, LogIn, Lock, LogOut, Building2, ChevronRight
} from 'lucide-react';
import { useAgentStore } from '../store/agentStore';
import { useAuthStore } from '../store/authStore';
import { useLanguageStore } from '../store/languageStore';
import LanguageSelector from '../components/layout/LanguageSelector';

const features = [
  {
    icon: MessageSquare,
    title: 'Clinical Wayfinding Assistant',
    desc: 'Intelligent natural language navigation for departments, diagnostic labs, and counters.',
    tag: 'Interactive AI'
  },
  {
    icon: FileText,
    title: 'Secure Medical Document Hub',
    desc: 'Encrypted patient report sharing, automated parameter breakdown, and clinical verification.',
    tag: 'Encrypted Hub'
  },
  {
    icon: Stethoscope,
    title: 'Attending Physician Portal',
    desc: 'Clinical inbox for doctors to inspect verified diagnostic findings and dispatch advisories.',
    tag: 'Clinical Portal'
  },
  {
    icon: Map,
    title: 'Multifloor Hospital Visualizer',
    desc: '5-floor architectural wayfinding with elevator and wheelchair accessible routes.',
    tag: 'Wayfinding Map'
  },
  {
    icon: Calendar,
    title: 'Real-Time Appointment Flow',
    desc: 'Smart queue synchronization, estimated wait telemetry, and departure guidance.',
    tag: 'Smart Queue'
  },
  {
    icon: Shield,
    title: 'Role-Based Privacy & RBAC',
    desc: 'Strict object-level access isolation protecting clinical records and physician communications.',
    tag: 'Zero-Trust RBAC'
  },
];

const quickPrompts = [
  'I need an MRI scan',
  'Where is Cardiology counter?',
  'Upload blood report for review',
  'Find Pathology Lab (Level 1)',
  'My scheduled appointment',
  'Wheelchair route to Radiology',
];

const stats = [
  { value: '13', label: 'Clinical Specialties', desc: 'Full multi-department coverage' },
  { value: '24/7', label: 'Emergency Trauma Support', desc: 'Zero-delay priority routing' },
  { value: '100%', label: 'RBAC Data Isolation', desc: 'BOLA & IDOR safe' },
  { value: '< 2 min', label: 'Average Wayfinding Time', desc: 'Direct counter routing' },
];

export default function LandingPage() {
  const navigate = useNavigate();
  const { setEmergencyMode } = useAgentStore();
  const { user, isAuthenticated, logout } = useAuthStore();
  const { t } = useLanguageStore();
  const [searchQuery, setSearchQuery] = useState('');

  const features = [
    {
      icon: MessageSquare,
      title: t('landing.feat_wayfinding', 'Clinical Wayfinding Assistant'),
      desc: t('landing.feat_wayfinding_desc', 'Intelligent natural language navigation for departments, diagnostic labs, and counters.'),
      tag: t('landing.feat_wayfinding_tag', 'Interactive AI')
    },
    {
      icon: FileText,
      title: t('landing.feat_hub', 'Secure Medical Document Hub'),
      desc: t('landing.feat_hub_desc', 'Encrypted patient report sharing, automated parameter breakdown, and clinical verification.'),
      tag: t('landing.feat_hub_tag', 'Encrypted Hub')
    },
    {
      icon: Stethoscope,
      title: t('landing.feat_portal', 'Attending Physician Portal'),
      desc: t('landing.feat_portal_desc', 'Clinical inbox for doctors to inspect verified diagnostic findings and dispatch advisories.'),
      tag: t('landing.feat_portal_tag', 'Clinical Portal')
    },
    {
      icon: Map,
      title: t('landing.feat_map', 'Multifloor Hospital Visualizer'),
      desc: t('landing.feat_map_desc', '5-floor architectural wayfinding with elevator and wheelchair accessible routes.'),
      tag: t('landing.feat_map_tag', 'Wayfinding Map')
    },
    {
      icon: Calendar,
      title: t('landing.feat_queue', 'Real-Time Appointment Flow'),
      desc: t('landing.feat_queue_desc', 'Smart queue synchronization, estimated wait telemetry, and departure guidance.'),
      tag: t('landing.feat_queue_tag', 'Smart Queue')
    },
    {
      icon: Shield,
      title: t('landing.feat_rbac', 'Role-Based Privacy & RBAC'),
      desc: t('landing.feat_rbac_desc', 'Strict object-level access isolation protecting clinical records and physician communications.'),
      tag: t('landing.feat_rbac_tag', 'Zero-Trust RBAC')
    },
  ];

  const quickPrompts = [
    t('landing.prompt_mri', 'I need an MRI scan'),
    t('landing.prompt_cardio', 'Where is Cardiology counter?'),
    t('landing.prompt_blood', 'Upload blood report for review'),
    t('landing.prompt_pathology', 'Find Pathology Lab (Level 1)'),
    t('landing.prompt_apt', 'My scheduled appointment'),
    t('landing.prompt_wheelchair', 'Wheelchair route to Radiology'),
  ];

  const stats = [
    { value: '13', label: t('dashboard.stat_specialties', 'Clinical Specialties'), desc: t('dashboard.stat_specialties_desc', 'Full multi-department coverage') },
    { value: '24/7', label: t('dashboard.stat_trauma', 'Emergency Trauma Support'), desc: t('dashboard.stat_trauma_desc', 'Zero-delay priority routing') },
    { value: '100%', label: t('dashboard.stat_rbac', 'RBAC Data Isolation'), desc: t('dashboard.stat_rbac_desc', 'BOLA & IDOR safe') },
    { value: '< 2 min', label: t('dashboard.stat_queue', 'Average Wayfinding Time'), desc: t('dashboard.stat_queue_desc', 'Direct counter routing') },
  ];

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchQuery.trim()) {
      navigate(`/assistant?q=${encodeURIComponent(searchQuery.trim())}`);
    } else {
      navigate('/assistant');
    }
  };

  const handlePortalEnter = () => {
    if (isAuthenticated && user) {
      const dest = user.role === 'doctor' ? '/doctor' : user.role === 'admin' ? '/admin' : '/assistant';
      navigate(dest);
    } else {
      navigate('/login');
    }
  };

  return (
    <div className="relative min-h-screen bg-[#F6FAF7] dark:bg-[#0E181A] text-[#153238] dark:text-[#F4F8F6] transition-colors duration-300">
      {/* Subtle Ambient Background Gradients */}
      <div className="fixed inset-0 pointer-events-none z-0 overflow-hidden">
        <div className="absolute -top-32 -right-32 w-[600px] h-[600px] bg-[#E0ECDE]/80 dark:bg-[#2C6975]/15 rounded-full blur-[140px]" />
        <div className="absolute top-1/2 -left-32 w-[550px] h-[550px] bg-[#CDE0C9]/40 dark:bg-[#68B2A0]/10 rounded-full blur-[140px]" />
      </div>

      {/* Top Header */}
      <header className="relative z-10 max-w-7xl mx-auto px-6 py-5 flex items-center justify-between border-b border-[#CDE0C9]/50 dark:border-[#244146] backdrop-blur-md">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-gradient-to-tr from-[#2C6975] to-[#68B2A0] rounded-xl flex items-center justify-center shadow-md shadow-[#2C6975]/20 text-white">
            <Compass className="w-5 h-5" />
          </div>
          <div>
            <div className="text-base font-extrabold tracking-tight text-[#153238] dark:text-[#F4F8F6]">
              MediGuide <span className="text-[#68B2A0]">AI</span>
            </div>
            <div className="text-[10px] text-[#2C6975] dark:text-[#A4D0C2] font-bold uppercase tracking-wider">
              {t('header.hospital_name', 'NovaCare Hospital')}
            </div>
          </div>
        </div>

        {/* Header Right Actions */}
        <div className="flex items-center gap-3">
          <LanguageSelector variant="header" />

          {isAuthenticated && user ? (
            <div className="flex items-center gap-3">
              <div className="hidden sm:flex items-center gap-2 bg-[#E0ECDE]/60 dark:bg-[#1C3337] border border-[#CDE0C9] dark:border-[#244146] px-3 py-1.5 rounded-xl text-xs">
                <span className="w-2 h-2 rounded-full bg-[#68B2A0]" />
                <span className="font-bold text-[#153238] dark:text-[#F4F8F6]">{user.name}</span>
                <span className="px-1.5 py-0.5 rounded text-[10px] font-extrabold bg-[#2C6975] text-white uppercase">
                  {user.role}
                </span>
              </div>

              <button
                onClick={handlePortalEnter}
                className="btn-primary py-2 px-4 text-xs font-bold cursor-pointer"
              >
                {t('landing.enter_portal', 'Enter Patient Portal')} <ArrowRight className="w-3.5 h-3.5" />
              </button>

              <button
                onClick={logout}
                className="p-2 rounded-xl text-xs font-semibold bg-[#E0ECDE]/60 dark:bg-[#1C3337] border border-[#CDE0C9] dark:border-[#244146] text-[#3B5F66] dark:text-[#CDE0C9] hover:text-rose-500 transition-colors cursor-pointer"
                title={t('nav.signout', 'Sign Out')}
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-2.5">
              <button
                onClick={() => navigate('/login')}
                className="btn-secondary py-2 px-4 text-xs font-bold cursor-pointer"
              >
                <LogIn className="w-3.5 h-3.5" />
                {t('landing.sign_in', 'Sign In')}
              </button>
              <button
                onClick={() => navigate('/assistant')}
                className="btn-primary py-2 px-4 text-xs font-bold cursor-pointer"
              >
                {t('nav.launch_assistant', 'Launch Assistant')} <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>
      </header>

      {/* Hero Section */}
      <section className="relative z-10 max-w-5xl mx-auto px-6 pt-16 pb-12 text-center">
        {/* Status Pill */}
        <motion.div
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#E0ECDE] dark:bg-[#1C3337] border border-[#CDE0C9] dark:border-[#244146] text-xs font-bold text-[#2C6975] dark:text-[#A4D0C2] mb-6 shadow-xs"
        >
          <span className="w-2 h-2 rounded-full bg-[#68B2A0] animate-ping" />
          <span>{t('landing.badge', 'Hospital Navigation & Care Intelligence')}</span>
        </motion.div>

        <motion.h1
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
          className="text-4xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight leading-[1.15] text-[#153238] dark:text-[#F4F8F6]"
        >
          {t('landing.hero_title', 'Indoor Hospital Wayfinding & AI Patient Navigation')}
        </motion.h1>

        <motion.p
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2 }}
          className="mt-6 text-base sm:text-lg text-[#3B5F66] dark:text-[#CDE0C9] max-w-2xl mx-auto leading-relaxed font-normal"
        >
          {t('landing.hero_desc', 'Multi-floor indoor GPS, real-time OPD queue telemetry, encrypted diagnostic records sharing, and doctor triage.')}
        </motion.p>

        {/* Search / Prompt Input Bar */}
        <motion.form
          initial={{ opacity: 0, y: 15 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.3 }}
          onSubmit={handleSearchSubmit}
          className="mt-8 max-w-2xl mx-auto flex items-center gap-2 p-2 bg-white dark:bg-[#142427] rounded-2xl border border-[#CDE0C9] dark:border-[#244146] shadow-card focus-within:border-[#68B2A0] focus-within:ring-3 focus-within:ring-[#68B2A0]/20 transition-all"
        >
          <div className="pl-3 text-[#68B2A0]">
            <Search className="w-5 h-5" />
          </div>
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={t('landing.search_placeholder', 'Where do you need to go? (e.g., MRI scan, Cardiology, Blood Test...)')}
            className="flex-1 bg-transparent border-none text-sm text-[#153238] dark:text-[#F4F8F6] placeholder-[#6B8B91] dark:placeholder-[#8AA8A0] focus:outline-none font-medium px-2 py-2"
          />
          <button
            type="submit"
            className="btn-primary py-2.5 px-5 text-xs font-bold rounded-xl cursor-pointer"
          >
            {t('landing.find_route', 'Find Route')} <ArrowRight className="w-4 h-4" />
          </button>
        </motion.form>

        {/* Quick Suggestion Chips */}
        <div className="mt-4 flex flex-wrap items-center justify-center gap-2 max-w-3xl mx-auto">
          <span className="text-xs font-bold text-[#6B8B91] dark:text-[#8AA8A0] mr-1">{t('landing.quick_help', 'Quick Routes:')}</span>
          {quickPrompts.map((prompt) => (
            <button
              key={prompt}
              onClick={() => navigate(`/assistant?q=${encodeURIComponent(prompt)}`)}
              className="px-3 py-1 text-xs font-semibold rounded-full bg-[#E0ECDE]/70 dark:bg-[#1C3337] border border-[#CDE0C9] dark:border-[#244146] text-[#2C6975] dark:text-[#CDE0C9] hover:bg-[#CDE0C9] dark:hover:bg-[#244146] hover:text-[#153238] dark:hover:text-white transition-all shadow-xs cursor-pointer"
            >
              {prompt}
            </button>
          ))}
        </div>

        {/* Emergency Fast Action */}
        <div className="mt-8 flex items-center justify-center gap-4">
          <button
            onClick={() => { setEmergencyMode(true); navigate('/assistant'); }}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-rose-500/10 border border-rose-500/25 text-rose-600 dark:text-rose-400 text-xs font-bold hover:bg-rose-500/20 transition-all cursor-pointer"
          >
            <AlertCircle className="w-4 h-4 text-rose-500" />
            <span>{t('emergency.action', 'Emergency / Urgent Trauma Navigation')}</span>
          </button>
        </div>
      </section>

      {/* Hospital Metrics Strip */}
      <section className="relative z-10 max-w-6xl mx-auto px-6 py-6">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {stats.map((stat, i) => (
            <div
              key={i}
              className="card bg-white p-5 rounded-2xl border border-[#CDE0C9]/60 dark:border-[#244146] text-center space-y-1 shadow-subtle"
            >
              <div className="text-2xl sm:text-3xl font-extrabold text-[#125B50] tracking-tight">
                {stat.value}
              </div>
              <div className="text-xs font-bold text-[#172033]">
                {stat.label}
              </div>
              <div className="text-[11px] font-medium text-[#4B5563]">
                {stat.desc}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Core Features Grid */}
      <section className="relative z-10 max-w-6xl mx-auto px-6 py-12">
        <div className="text-center max-w-xl mx-auto mb-10 space-y-2">
          <span className="text-xs font-extrabold uppercase tracking-wider text-[#68B2A0]">{t('landing.features_title', 'Hospital System Capabilities')}</span>
          <h2 className="text-2xl sm:text-3xl font-extrabold text-[#153238] dark:text-[#F4F8F6] tracking-tight">
            {t('landing.features_subtitle', 'Integrated Patient & Clinical Workflows')}
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {features.map((feat, i) => {
            const Icon = feat.icon;
            return (
              <div
                key={i}
                className="card-hover bg-white p-6 rounded-2xl border border-[#CDE0C9]/60 dark:border-[#244146] space-y-3 shadow-subtle group"
              >
                <div className="flex items-center justify-between">
                  <div className="w-10 h-10 rounded-xl bg-[#E0ECDE] text-[#125B50] flex items-center justify-center">
                    <Icon className="w-5 h-5" />
                  </div>
                  <span className="text-[10px] font-extrabold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-[#E0ECDE] text-[#0E483F] border border-[#CDE0C9]">
                    {feat.tag}
                  </span>
                </div>
                <h3 className="text-base font-bold text-[#172033] group-hover:text-[#125B50] transition-colors">
                  {feat.title}
                </h3>
                <p className="text-xs font-medium text-[#4B5563] leading-relaxed">
                  {feat.desc}
                </p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Footer */}
      <footer className="relative z-10 border-t border-[#CDE0C9]/60 dark:border-[#244146] py-8 text-center text-xs text-[#6B8B91] dark:text-[#8AA8A0]">
        <div className="max-w-6xl mx-auto px-6 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <Compass className="w-4 h-4 text-[#68B2A0]" />
            <span className="font-bold text-[#153238] dark:text-[#F4F8F6]">MediGuide AI</span>
            <span>· {t('header.subtitle', 'NovaCare Hospital Portal · Turn-by-Turn Wayfinding & Live Clinical Queue')}</span>
          </div>
          <div className="flex items-center gap-4 font-semibold text-[11px]">
            <button onClick={() => navigate('/security-audit')} className="hover:text-[#2C6975] dark:hover:text-[#68B2A0] cursor-pointer">
              {t('nav.security', 'Security & RBAC')}
            </button>
            <button onClick={() => navigate('/services')} className="hover:text-[#2C6975] dark:hover:text-[#68B2A0] cursor-pointer">
              {t('nav.doctors', 'Doctors & Clinics')}
            </button>
            <button onClick={() => navigate('/login')} className="hover:text-[#2C6975] dark:hover:text-[#68B2A0] cursor-pointer">
              {t('nav.signin', 'Sign In')}
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
