import React from 'react';
import { motion } from 'framer-motion';
import {
  CheckCircle2, Circle, Clock, MapPin, Navigation, ArrowRight,
  ShieldCheck, Loader2, Footprints, AlertCircle, Building2, User,
  ClipboardList, Stethoscope, TestTube2, Pill, Receipt, Check
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import type { JourneyStep, PatientJourneyData } from '../types';
import { useAgentStore } from '../store/agentStore';
import { useLanguageStore } from '../store/languageStore';

function getCategoryIcon(cat?: string) {
  switch (cat) {
    case 'registration':
      return <ClipboardList className="w-4 h-4 text-[#125B50]" />;
    case 'department_checkin':
      return <Building2 className="w-4 h-4 text-[#125B50]" />;
    case 'consultation':
      return <Stethoscope className="w-4 h-4 text-[#125B50]" />;
    case 'diagnostic':
      return <TestTube2 className="w-4 h-4 text-[#125B50]" />;
    case 'pharmacy':
      return <Pill className="w-4 h-4 text-[#125B50]" />;
    case 'billing':
      return <Receipt className="w-4 h-4 text-[#125B50]" />;
    default:
      return <Footprints className="w-4 h-4 text-[#125B50]" />;
  }
}

export default function JourneyTracker({
  journeyData,
  onCheckIn,
  checkingInStepId
}: {
  journeyData: PatientJourneyData;
  onCheckIn: (stepId: string) => void;
  checkingInStepId: string | null;
}) {
  const navigate = useNavigate();
  const { setActiveFloor, setHighlightedDepartment } = useAgentStore();
  const { t } = useLanguageStore();

  const steps = journeyData?.steps || [];
  const completedCount = steps.filter(s => s.status === 'completed').length;
  const progressPercent = steps.length > 0 ? Math.round((completedCount / steps.length) * 100) : 0;

  const currentStep = steps.find(s => s.status === 'current') || steps[0];
  const nextStep = steps.find(s => s.status === 'upcoming');

  const handleNavigateToStep = (step: JourneyStep) => {
    if (step.floor !== undefined) {
      setActiveFloor(step.floor);
    }
    if (step.category === 'department_checkin' || step.category === 'consultation') {
      setHighlightedDepartment(journeyData?.departmentId || 'cardiology');
    }
    navigate('/assistant', {
      state: {
        initialMessage: `How do I reach ${step.title} at ${step.location}?`
      }
    });
  };

  return (
    <div className="space-y-4 font-sans">
      {/* 1. Progress Header Card */}
      <div className="card bg-white border border-slate-200 p-5 rounded-2xl shadow-xs space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <div className="text-[10px] font-extrabold uppercase text-[#125B50] tracking-wider">{t('journey.progress_title', 'Hospital Visit Progress')}</div>
            <h3 className="text-base font-extrabold text-slate-900 mt-0.5">
              {completedCount} of {steps.length} Milestones Completed
            </h3>
          </div>
          <div className="text-right">
            <div className="text-2xl font-black text-[#125B50]">{progressPercent}%</div>
            <div className="text-[10px] font-bold text-slate-400">{t('journey.completed_tag', 'Completed')}</div>
          </div>
        </div>

        {/* Progress bar */}
        <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
          <motion.div
            initial={{ width: 0 }}
            animate={{ width: `${progressPercent}%` }}
            transition={{ duration: 0.5, ease: 'easeOut' }}
            className="h-full bg-gradient-to-r from-[#125B50] to-[#2D8B7A] rounded-full"
          />
        </div>
      </div>

      {/* 2. Current Location vs Next Step */}
      {currentStep && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Current Location */}
          <div className="card bg-white border-2 border-[#125B50] p-5 rounded-2xl shadow-xs space-y-2">
            <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#125B50]">
              <span className="w-2 h-2 rounded-full bg-[#125B50] animate-ping" />
              {t('journey.active_milestone', 'Active Milestone')}
            </div>
            <h4 className="text-base font-bold text-slate-900 leading-tight">{currentStep.title}</h4>
            <div className="text-xs font-semibold text-slate-600 flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5 text-[#125B50] flex-shrink-0" />
              <span>{currentStep.location}</span>
            </div>
            <p className="text-xs text-slate-500 leading-snug pt-1">
              {currentStep.description}
            </p>

            <div className="pt-3 flex items-center gap-2">
              <button
                onClick={() => onCheckIn(currentStep.id)}
                disabled={checkingInStepId === currentStep.id}
                className="btn-primary flex-1 text-xs py-2 px-3 font-bold cursor-pointer"
              >
                {checkingInStepId === currentStep.id ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Check className="w-3.5 h-3.5" />
                )}
                <span>{t('journey.check_in_btn', 'Check In at Counter')}</span>
              </button>
              <button
                onClick={() => handleNavigateToStep(currentStep)}
                className="btn-secondary text-xs py-2 px-3 font-semibold cursor-pointer"
              >
                <Navigation className="w-3.5 h-3.5 text-[#125B50]" />
                <span>{t('btn.navigate', 'Route')}</span>
              </button>
            </div>
          </div>

          {/* Next Step */}
          <div className="card bg-white border border-slate-200 p-5 rounded-2xl shadow-xs space-y-2">
            <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-400">
              <Clock className="w-3.5 h-3.5 text-slate-400" />
              {t('journey.next_stop', 'Next Scheduled Stop')}
            </div>
            <h4 className="text-base font-bold text-slate-900 leading-tight">
              {nextStep ? nextStep.title : 'Visit Wrap-Up'}
            </h4>
            <div className="text-xs font-semibold text-slate-600 flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5 text-[#125B50] flex-shrink-0" />
              <span>{nextStep ? nextStep.location : 'Main Hospital Exit / Pharmacy'}</span>
            </div>
            <p className="text-xs text-slate-500 leading-snug pt-1">
              {nextStep ? nextStep.description : 'Collect prescription and bill discharge.'}
            </p>
          </div>
        </div>
      )}

      {/* 3. Detailed Step Timeline */}
      <div className="card bg-white border border-slate-200 p-5 rounded-2xl shadow-xs space-y-4">
        <div className="text-xs font-extrabold text-slate-900 uppercase tracking-wider">
          {t('journey.timeline_title', 'Complete Patient Journey Timeline')}
        </div>

        <div className="space-y-4">
          {steps.map((step, idx) => {
            const isCompleted = step.status === 'completed';
            const isCurrent = step.status === 'current';
            return (
              <div key={step.id} className="flex items-start gap-3.5 group">
                {/* Milestone Marker */}
                <div className="flex flex-col items-center flex-shrink-0">
                  <button
                    onClick={() => {
                      if (!isCompleted) onCheckIn(step.id);
                    }}
                    className={`w-7 h-7 rounded-full flex items-center justify-center transition-all cursor-pointer ${
                      isCompleted
                        ? 'bg-[#125B50] text-white'
                        : isCurrent
                        ? 'bg-[#125B50] text-white ring-4 ring-[#125B50]/20'
                        : 'bg-slate-100 text-slate-600 border border-slate-200'
                    }`}
                  >
                    {isCompleted ? (
                      <Check className="w-4 h-4" />
                    ) : (
                      <span className="text-[11px] font-bold">{idx + 1}</span>
                    )}
                  </button>
                  {idx < steps.length - 1 && (
                    <div className={`w-0.5 h-8 mt-1.5 ${isCompleted ? 'bg-[#125B50]' : 'bg-slate-200'}`} />
                  )}
                </div>

                {/* Milestone Details */}
                <div className="flex-1 pb-1">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                    <div className="flex items-center gap-2">
                      <span className="p-1 rounded-lg bg-teal-50">
                        {getCategoryIcon(step.category)}
                      </span>
                      <h5 className={`text-xs font-bold ${isCurrent ? 'text-[#125B50]' : 'text-slate-900'}`}>
                        {step.title}
                      </h5>
                    </div>

                    <div className="flex items-center gap-2 text-[10px]">
                      {step.checkedInAt && (
                        <span className="text-emerald-700 font-bold">✓ Checked in at {step.checkedInAt}</span>
                      )}
                      {step.floor !== undefined && (
                        <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-bold">
                          {t('services.floor_level', 'Floor')} {step.floor === 0 ? 'G' : step.floor}
                        </span>
                      )}
                    </div>
                  </div>

                  <p className="text-xs text-slate-500 mt-1">{step.description}</p>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
