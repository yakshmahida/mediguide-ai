import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { AlertTriangle, Phone, MapPin, X, ArrowRight, Ambulance, Hospital, ShieldAlert } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAgentStore } from '../store/agentStore';
import { useLanguageStore } from '../store/languageStore';

export default function EmergencyModal() {
  const { isEmergencyMode, setEmergencyMode } = useAgentStore();
  const { t } = useLanguageStore();
  const navigate = useNavigate();

  const handleNavigate = () => {
    setEmergencyMode(false);
    navigate('/assistant');
  };

  return (
    <AnimatePresence>
      {isEmergencyMode && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs"
          onClick={() => setEmergencyMode(false)}
        >
          <motion.div
            initial={{ scale: 0.96, opacity: 0, y: 16 }}
            animate={{ scale: 1, opacity: 1, y: 0 }}
            exit={{ scale: 0.96, opacity: 0, y: 16 }}
            onClick={e => e.stopPropagation()}
            className="bg-white border border-rose-200 rounded-3xl shadow-2xl max-w-md w-full overflow-hidden"
          >
            {/* Header */}
            <div className="bg-rose-600 px-6 py-5 relative text-white">
              <button
                onClick={() => setEmergencyMode(false)}
                className="absolute top-4 right-4 p-1.5 text-rose-100 hover:text-white hover:bg-rose-700 rounded-lg transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 bg-white/20 rounded-xl flex items-center justify-center">
                  <ShieldAlert className="w-6 h-6 text-white" />
                </div>
                <div>
                  <div className="text-white font-extrabold text-lg">{t('emergency.protocol_title', 'EMERGENCY PROTOCOL')}</div>
                  <div className="text-rose-100 text-xs font-medium">{t('emergency.protocol_subtitle', 'NovaCare Critical Trauma Center')}</div>
                </div>
              </div>
            </div>

            {/* Content */}
            <div className="px-6 py-5 space-y-4 text-xs">
              <div className="bg-rose-50 border border-rose-200 rounded-2xl p-4 space-y-2.5">
                <div className="text-xs font-bold text-rose-800 flex items-center gap-1.5">
                  <AlertTriangle className="w-4 h-4 text-rose-600" /> {t('emergency.immediate_directions', 'Immediate Direction')}
                </div>
                <div className="flex items-start gap-2.5">
                  <MapPin className="w-4 h-4 text-rose-600 flex-shrink-0 mt-0.5" />
                  <div className="space-y-0.5">
                    <div className="font-bold text-slate-900">{t('emergency.er_department', 'Emergency Department (Trauma Center)')}</div>
                    <div className="text-slate-600">{t('emergency.location_desc', 'Ground Floor · Left Wing · Turn LEFT at Main Entrance Gate')}</div>
                    <div className="text-rose-700 font-bold mt-1">{t('emergency.bypass_note', 'Bypass regular registration counter.')}</div>
                  </div>
                </div>
              </div>

              {/* Emergency contacts */}
              <div className="space-y-2">
                <div className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider">{t('emergency.direct_lines', 'Direct Hospital Lines')}</div>
                {[
                  { label: t('emergency.trauma_helpline', 'Emergency Trauma Helpline'), number: '+91 98765 00000', icon: Hospital },
                  { label: t('emergency.ambulance_service', 'National Ambulance Service'), number: '108', icon: Ambulance },
                  { label: t('emergency.hospital_desk', 'Hospital Operations Desk'), number: '+91 98765 43200', icon: Phone },
                ].map(c => {
                  const Icon = c.icon;
                  return (
                    <a
                      key={c.number}
                      href={`tel:${c.number}`}
                      className="flex items-center gap-3 p-3 bg-slate-50 border border-slate-200 rounded-xl hover:border-[#125B50] transition-colors group"
                    >
                      <div className="w-8 h-8 rounded-lg bg-teal-50 flex items-center justify-center text-[#125B50]">
                        <Icon className="w-4 h-4" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="text-[11px] text-slate-400 font-semibold">{c.label}</div>
                        <div className="font-bold text-sm text-slate-900">{c.number}</div>
                      </div>
                      <Phone className="w-4 h-4 text-slate-400 group-hover:text-[#125B50]" />
                    </a>
                  );
                })}
              </div>

              <div className="flex items-center justify-between gap-3 pt-2">
                <button
                  onClick={() => setEmergencyMode(false)}
                  className="btn-secondary text-xs py-2 px-4 font-bold flex-1 cursor-pointer"
                >
                  {t('emergency.dismiss_alert', 'Dismiss Alert')}
                </button>
                <button
                  onClick={handleNavigate}
                  className="btn-primary text-xs py-2 px-4 font-bold flex-1 flex items-center justify-center gap-2 cursor-pointer"
                >
                  <span>{t('emergency.route_to_er', 'Route to ER')}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
