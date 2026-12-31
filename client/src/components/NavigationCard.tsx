import React from 'react';
import { motion } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import {
  MapPin, Clock, Users, FileText, CheckCircle2, ChevronRight, ArrowRight, Map, Navigation, AlertCircle
} from 'lucide-react';
import type { NavigationPlan } from '../types';
import { formatTime, getFloorLabel, getStepIcon, getStepClass } from '../lib/utils';
import { useAgentStore } from '../store/agentStore';

interface NavigationCardProps {
  plan: NavigationPlan;
  compact?: boolean;
}

export default function NavigationCard({ plan, compact = false }: NavigationCardProps) {
  const { completedSteps, toggleStepComplete, setNavigationPlan, setActiveFloor } = useAgentStore();
  const navigate = useNavigate();

  const handleViewOnMap = () => {
    setNavigationPlan(plan);
    setActiveFloor(plan.floor);
    navigate('/map');
  };

  const handleViewFull = () => {
    setNavigationPlan(plan);
    navigate('/navigation');
  };

  if (plan.emergencyRoute) {
    return (
      <motion.div
        initial={{ opacity: 0, scale: 0.98 }}
        animate={{ opacity: 1, scale: 1 }}
        className="bg-rose-500/10 border-2 border-rose-500/40 rounded-2xl p-4 space-y-3"
      >
        <div className="flex items-center gap-2.5">
          <AlertCircle className="w-5 h-5 text-rose-600 dark:text-rose-400 animate-pulse" />
          <div>
            <div className="font-bold text-rose-800 dark:text-rose-200 text-sm">Emergency Priority Route</div>
            <div className="text-xs text-rose-600 dark:text-rose-300">Follow immediately — bypass regular triage desk</div>
          </div>
        </div>
        {plan.steps.map(step => (
          <div key={step.stepNumber} className="flex gap-3 items-start">
            <span className="text-sm font-bold text-rose-700 dark:text-rose-300 flex-shrink-0">Step {step.stepNumber}</span>
            <div>
              <div className="text-xs font-semibold text-rose-900 dark:text-white">{step.location}</div>
              <div className="text-xs text-rose-700 dark:text-rose-300">{step.instruction}</div>
            </div>
          </div>
        ))}
        <div className="text-xs text-rose-700 dark:text-rose-300 font-semibold pt-2 border-t border-rose-500/20">
          📞 Emergency Trauma Desk: +91 98765 00000 · Ambulance: 108
        </div>
      </motion.div>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      className="bg-white dark:bg-[#142427] border border-[#CDE0C9] dark:border-[#244146] rounded-2xl shadow-subtle overflow-hidden"
    >
      {/* Header */}
      <div className="bg-gradient-to-r from-[#2C6975] to-[#68B2A0] px-4 py-3 text-white">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <MapPin className="w-4 h-4 text-white/90" />
            <div>
              <div className="text-white font-extrabold text-sm">{plan.destination}</div>
              <div className="text-[#E0ECDE] text-[10px] font-semibold">{plan.destinationDetail} · {getFloorLabel(plan.floor)}</div>
            </div>
          </div>
          <div className="text-right">
            <div className="text-white font-extrabold text-base">{plan.totalWalkTime}m</div>
            <div className="text-[#E0ECDE] text-[10px] font-medium">walk time</div>
          </div>
        </div>
      </div>

      {/* Stats row */}
      <div className="flex divide-x divide-[#CDE0C9]/50 dark:divide-[#244146] border-b border-[#CDE0C9]/50 dark:border-[#244146] bg-[#F6FAF7] dark:bg-[#1C3337]/40">
        <div className="flex-1 flex items-center gap-1.5 px-3 py-2">
          <Clock className="w-3.5 h-3.5 text-[#68B2A0]" />
          <div>
            <div className="text-xs font-bold text-[#153238] dark:text-[#F4F8F6]">{plan.queueWaitTime} min</div>
            <div className="text-[10px] text-[#6B8B91] dark:text-[#8AA8A0]">queue wait</div>
          </div>
        </div>
        <div className="flex-1 flex items-center gap-1.5 px-3 py-2">
          <Navigation className="w-3.5 h-3.5 text-[#2C6975] dark:text-[#A4D0C2]" />
          <div>
            <div className="text-xs font-bold text-[#153238] dark:text-[#F4F8F6]">{plan.steps.length} steps</div>
            <div className="text-[10px] text-[#6B8B91] dark:text-[#8AA8A0]">in route</div>
          </div>
        </div>
        <div className="flex-1 flex items-center gap-1.5 px-3 py-2">
          <Users className="w-3.5 h-3.5 text-[#68B2A0]" />
          <div>
            <div className="text-xs font-bold text-[#153238] dark:text-[#F4F8F6]">Counter {plan.counter}</div>
            <div className="text-[10px] text-[#6B8B91] dark:text-[#8AA8A0]">check in</div>
          </div>
        </div>
      </div>

      {/* Steps */}
      <div className="p-4 space-y-2.5">
        <div className="text-[11px] font-bold text-[#68B2A0] uppercase tracking-wider mb-2">Step-by-Step Wayfinding</div>
        {(compact ? plan.steps.slice(0, 4) : plan.steps).map((step, idx) => {
          const isCompleted = completedSteps.has(step.stepNumber);
          return (
            <div key={step.stepNumber} className="flex gap-3 items-start group">
              {/* Step indicator */}
              <div className="flex flex-col items-center flex-shrink-0">
                <button
                  onClick={() => toggleStepComplete(step.stepNumber)}
                  className={`w-5 h-5 rounded-full border flex items-center justify-center transition-all duration-150 ${
                    isCompleted
                      ? 'bg-[#68B2A0] border-[#68B2A0] text-white'
                      : 'border-[#CDE0C9] dark:border-[#244146] hover:border-[#68B2A0] bg-white dark:bg-[#1C3337]'
                  }`}
                >
                  {isCompleted
                    ? <CheckCircle2 className="w-3.5 h-3.5" />
                    : <span className="text-[10px] font-bold text-[#3B5F66] dark:text-[#CDE0C9]">{step.stepNumber}</span>
                  }
                </button>
                {idx < (compact ? Math.min(plan.steps.length, 4) : plan.steps.length) - 1 && (
                  <div className={`w-0.5 h-4 mt-1 ${isCompleted ? 'bg-[#68B2A0]' : 'bg-[#E0ECDE] dark:bg-[#244146]'}`} />
                )}
              </div>

              {/* Step content */}
              <div className={`flex-1 pb-1 ${isCompleted ? 'opacity-50' : ''}`}>
                <div className="flex items-start gap-1.5">
                  <div>
                    <div className={`text-xs font-bold ${isCompleted ? 'line-through text-[#6B8B91]' : 'text-[#153238] dark:text-[#F4F8F6]'}`}>
                      {step.location}
                    </div>
                    <div className="text-[11px] text-[#3B5F66] dark:text-[#CDE0C9] mt-0.5">{step.instruction}</div>
                    {step.estimatedTime > 0 && (
                      <span className="text-[10px] text-[#6B8B91] dark:text-[#8AA8A0] mt-0.5 inline-block">~{step.estimatedTime} min walk</span>
                    )}
                  </div>
                </div>
              </div>
            </div>
          );
        })}

        {compact && plan.steps.length > 4 && (
          <button onClick={handleViewFull} className="text-xs text-[#2C6975] dark:text-[#68B2A0] hover:underline font-bold flex items-center gap-1 pl-8">
            +{plan.steps.length - 4} more steps <ChevronRight className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {/* Documents Required */}
      {plan.requiredDocuments.length > 0 && (
        <div className="px-4 pb-3">
          <div className="bg-[#E0ECDE]/60 dark:bg-[#1C3337] border border-[#CDE0C9] dark:border-[#244146] rounded-xl p-3">
            <div className="flex items-center gap-1.5 mb-1.5">
              <FileText className="w-3.5 h-3.5 text-[#2C6975] dark:text-[#A4D0C2]" />
              <span className="text-[10px] font-bold text-[#2C6975] dark:text-[#A4D0C2] uppercase tracking-wide">Documents to Carry</span>
            </div>
            <ul className="space-y-1">
              {plan.requiredDocuments.map(doc => (
                <li key={doc} className="text-xs text-[#153238] dark:text-[#CDE0C9] flex items-center gap-1.5">
                  <span className="text-[#68B2A0] font-bold flex-shrink-0">✓</span> {doc}
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}

      {/* Actions */}
      <div className="flex gap-2 p-3 border-t border-[#CDE0C9]/50 dark:border-[#244146] bg-[#F6FAF7] dark:bg-[#142427]">
        <button
          onClick={handleViewOnMap}
          className="flex-1 btn-secondary py-1.5 text-xs font-bold rounded-xl"
        >
          <Map className="w-3.5 h-3.5" /> View on Map
        </button>
        <button
          onClick={handleViewFull}
          className="flex-1 btn-primary py-1.5 text-xs font-bold rounded-xl"
        >
          Full Route <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </motion.div>
  );
}
