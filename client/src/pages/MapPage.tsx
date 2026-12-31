import React from 'react';
import { Map, Info, Building2, TestTube2, Baby, Heart } from 'lucide-react';
import HospitalMap from '../components/HospitalMap';
import { useAgentStore } from '../store/agentStore';
import { useLanguageStore } from '../store/languageStore';

export default function MapPage() {
  const { navigationPlan } = useAgentStore();
  const { t } = useLanguageStore();

  return (
    <div className="min-h-screen bg-[#F4F7F6] p-4 sm:p-6 lg:p-8 space-y-6 max-w-5xl mx-auto text-slate-900 font-sans">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#125B50] flex items-center justify-center text-white shadow-xs">
              <Map className="w-5 h-5" />
            </div>
            <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight">
              {t('maps.title', 'Hospital Interactive Floor Maps')}
            </h1>
          </div>
          <p className="text-xs text-slate-500 font-medium mt-1">
            {t('maps.subtitle', 'NovaCare Multispeciality Hospital — Multifloor Clinical Wayfinding Directory')}
          </p>
        </div>

        {navigationPlan && (
          <div className="badge-confirmed self-start sm:self-auto">
            {t('maps.route_active', 'Route Active:')} {navigationPlan.destination}
          </div>
        )}
      </div>

      {/* Active route hint */}
      {navigationPlan && (
        <div className="bg-teal-50 border border-teal-200 rounded-2xl p-4 flex items-start gap-3 shadow-xs">
          <Info className="w-4 h-4 text-[#125B50] flex-shrink-0 mt-0.5" />
          <div className="text-xs font-medium text-slate-800">
            <strong>{t('maps.route_active', 'Active Navigation:')}</strong> {t('maps.active_nav_desc', `Routing to ${navigationPlan.destination} on Floor ${navigationPlan.floor}.`).replace('{destination}', navigationPlan.destination).replace('{floor}', String(navigationPlan.floor))}
          </div>
        </div>
      )}

      {/* Map Container */}
      <div className="card bg-white border border-slate-200 p-5 rounded-2xl shadow-xs">
        <HospitalMap />
      </div>

      {/* Hospital Block Info Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { icon: Building2, title: t('maps.block_main', 'Main Clinical Block'), desc: t('maps.block_main_desc', 'Floors G–4, Outpatient clinics & surgery') },
          { icon: TestTube2, title: t('maps.block_diag', 'Diagnostic Block'), desc: t('maps.block_diag_desc', 'Floor 2, MRI, CT & Radiology') },
          { icon: Baby, title: t('maps.block_peds', "Pediatrics & NICU"), desc: t('maps.block_peds_desc', 'Floor 1, Pediatric care unit') },
          { icon: Heart, title: t('maps.block_cardio', "Cardiology Center"), desc: t('maps.block_cardio_desc', 'Floor 3, Cardiac ICU & Catheterization') },
        ].map(b => {
          const Icon = b.icon;
          return (
            <div key={b.title} className="card bg-white border border-slate-200 p-4 rounded-2xl shadow-xs space-y-1.5">
              <div className="w-8 h-8 rounded-xl bg-teal-50 flex items-center justify-center text-[#125B50]">
                <Icon className="w-4 h-4" />
              </div>
              <div className="text-xs font-bold text-slate-900">{b.title}</div>
              <div className="text-[11px] text-slate-500">{b.desc}</div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
