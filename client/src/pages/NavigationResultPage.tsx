import React from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { MessageSquare, MapPin, Clock, ArrowRight, Navigation } from 'lucide-react';
import { useAgentStore } from '../store/agentStore';
import NavigationCard from '../components/NavigationCard';
import { useLanguageStore } from '../store/languageStore';

export default function NavigationResultPage() {
  const { navigationPlan } = useAgentStore();
  const { t } = useLanguageStore();
  const navigate = useNavigate();

  if (!navigationPlan) {
    return (
      <div className="flex flex-col min-h-[70vh] items-center justify-center p-8 text-center">
        <div className="w-16 h-16 bg-gray-100 rounded-2xl flex items-center justify-center mb-4">
          <Navigation className="w-8 h-8 text-gray-400" />
        </div>
        <h2 className="text-lg font-bold text-gray-700 mb-2">No Route Generated Yet</h2>
        <p className="text-sm text-gray-500 mb-6 max-w-xs">
          Ask the AI assistant what you need and it will generate a personalized navigation route for you.
        </p>
        <button onClick={() => navigate('/assistant')} className="btn-primary cursor-pointer">
          <MessageSquare className="w-4 h-4" /> {t('nav.assistant', 'Open AI Assistant')}
        </button>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F4F7F6] p-4 sm:p-6 lg:p-8 space-y-6 max-w-5xl mx-auto text-slate-900 font-sans">
      {/* Page header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-lg font-bold text-gray-900">{t('nav.navigation', 'Your Navigation Route')}</h1>
          <p className="text-xs text-gray-500 mt-0.5">Follow these steps to reach your destination</p>
        </div>
        <button onClick={() => navigate('/assistant')} className="btn-ghost text-xs cursor-pointer">
          <MessageSquare className="w-3.5 h-3.5" /> Ask Again
        </button>
      </div>

      {/* Destination summary */}
      <div className="bg-gradient-to-r from-primary-500 to-primary-600 rounded-2xl p-5 text-white shadow-elevated">
        <div className="flex items-start justify-between">
          <div>
            <div className="text-primary-100 text-xs font-medium mb-1">Destination</div>
            <div className="text-xl font-bold">{navigationPlan.destination}</div>
            <div className="text-primary-100 text-sm mt-1">{navigationPlan.destinationDetail}</div>
            <div className="flex items-center gap-3 mt-3">
              <div className="flex items-center gap-1">
                <MapPin className="w-3.5 h-3.5 text-primary-200" />
                <span className="text-sm text-primary-100">{t('services.floor_level', 'Floor')} {navigationPlan.floor} · {t('dashboard.room', 'Room')} {navigationPlan.room}</span>
              </div>
            </div>
          </div>
          <div className="text-right">
            <div className="text-3xl font-bold">{navigationPlan.totalEstimatedTime}</div>
            <div className="text-primary-100 text-xs">min total</div>
            <div className="text-xs text-primary-200 mt-1">
              {navigationPlan.totalWalkTime}m walk + {navigationPlan.queueWaitTime}m queue
            </div>
          </div>
        </div>
      </div>

      {/* Full navigation card */}
      <NavigationCard plan={navigationPlan} compact={false} />

      {/* Accessibility note */}
      {navigationPlan.accessibilityMode !== 'standard' && (
        <div className="bg-purple-50 border border-purple-100 rounded-xl p-3 flex items-center gap-2">
          <span className="text-lg">♿</span>
          <span className="text-xs text-purple-700 font-medium">
            {navigationPlan.accessibilityMode === 'wheelchair' ? 'Wheelchair-accessible route — all elevators, no stairs' :
             navigationPlan.accessibilityMode === 'elderly' ? 'Elderly-friendly route — elevator priority, slower pace' :
             `${navigationPlan.accessibilityMode} mode active`}
          </span>
        </div>
      )}
    </div>
  );
}
