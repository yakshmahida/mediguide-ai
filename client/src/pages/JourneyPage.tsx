import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Activity, RotateCcw, Calendar, User, MapPin, Clock, Navigation,
  AlertCircle, Phone, CheckCircle2, Plus, Sparkles, HelpCircle, X,
  Shield, Check, Footprints
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import JourneyTracker from '../components/JourneyTracker';
import {
  getPatientJourney,
  checkInJourneyStep,
  resetPatientJourney,
  getAppointments,
  bindAppointmentToJourney
} from '../lib/api';
import type { PatientJourneyData, Appointment } from '../types';
import { useAuthStore } from '../store/authStore';
import { useAgentStore } from '../store/agentStore';
import { useLanguageStore } from '../store/languageStore';

export default function JourneyPage() {
  const { user } = useAuthStore();
  const { setActiveFloor, setHighlightedDepartment } = useAgentStore();
  const { t } = useLanguageStore();
  const navigate = useNavigate();

  const currentPatientId = user?.patientId || 'DEMO_PATIENT';

  const [journeyData, setJourneyData] = useState<PatientJourneyData | null>(null);
  const [activeAppointment, setActiveAppointment] = useState<Appointment | null>(null);
  const [loading, setLoading] = useState(true);
  const [checkingInStepId, setCheckingInStepId] = useState<string | null>(null);

  // Modals
  const [showResetModal, setShowResetModal] = useState(false);

  useEffect(() => {
    loadJourneyAndAppointment();
  }, [currentPatientId]);

  const loadJourneyAndAppointment = async () => {
    setLoading(true);
    try {
      const [journeyRes, aptRes] = await Promise.all([
        getPatientJourney(currentPatientId),
        getAppointments()
      ]);

      const aptList = aptRes.appointments || [];
      const upcomingApt = aptList.find((a: Appointment) => a.status !== 'Cancelled') || aptList[0] || null;
      setActiveAppointment(upcomingApt);

      if (journeyRes.success && journeyRes.journey) {
        setJourneyData(journeyRes.journey);
      }
    } catch (err) {
      console.error('Failed to load patient journey:', err);
    } finally {
      setLoading(false);
    }
  };

  // Check In Handler
  const handleCheckIn = async (stepId: string) => {
    setCheckingInStepId(stepId);
    try {
      const res = await checkInJourneyStep(stepId, currentPatientId);
      if (res.success && res.journey) {
        setJourneyData(res.journey);
        toast.success(`Checked in at ${res.checkedInAt}`);
      }
    } catch {
      toast.error('Failed to record check-in. Please try again.');
    } finally {
      setCheckingInStepId(null);
    }
  };

  // Reset Journey Handler
  const handleResetConfirm = async () => {
    try {
      const res = await resetPatientJourney(currentPatientId);
      if (res.success && res.journey) {
        setJourneyData(res.journey);
        setShowResetModal(false);
        toast.success('Journey progress reset to start.');
      }
    } catch {
      toast.error('Failed to reset journey.');
    }
  };

  return (
    <div className="min-h-screen bg-[#F4F7F6] p-4 sm:p-6 lg:p-8 space-y-6 max-w-5xl mx-auto text-slate-900 font-sans">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#125B50] flex items-center justify-center text-white shadow-xs">
              <Footprints className="w-5 h-5" />
            </div>
            <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight">
              {t('journey.title', 'Hospital Visit Journey')}
            </h1>
          </div>
          <p className="text-xs text-slate-500 font-medium mt-1">
            {t('journey.subtitle', 'Track your outpatient path, counter check-ins, and consultation milestones in real-time')}
          </p>
        </div>

        <button
          onClick={() => setShowResetModal(true)}
          className="btn-secondary text-xs py-2 px-3 font-semibold flex items-center gap-1.5 self-start sm:self-auto cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>{t('journey.reset_btn', 'Reset Progress')}</span>
        </button>
      </div>

      {/* Linked Appointment Card */}
      {activeAppointment && (
        <div className="card bg-white border border-slate-200 p-5 rounded-2xl shadow-xs space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-extrabold text-[#125B50] uppercase tracking-wider">
              {t('journey.active_visit_linked', 'Linked Outpatient Appointment')}
            </span>
            <span className="badge-confirmed">
              {t('appointments.token', 'Token #')}{activeAppointment.tokenNumber}
            </span>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-1">
            <div>
              <h3 className="font-extrabold text-base text-slate-900 flex items-center gap-2">
                <User className="w-4 h-4 text-[#125B50]" />
                {activeAppointment.doctorName}
              </h3>
              <div className="text-xs font-bold text-[#125B50]">
                {activeAppointment.departmentName} · {t('appointments.room', 'Room')} {activeAppointment.room}, {t('appointments.floor', 'Floor')} {activeAppointment.floor === 0 ? 'G' : activeAppointment.floor}
              </div>
            </div>

            <div className="text-right">
              <div className="text-sm font-extrabold text-slate-900">
                {activeAppointment.displayDate || activeAppointment.date} at {activeAppointment.time || activeAppointment.timeSlot}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Main Journey Tracker */}
      {loading ? (
        <div className="space-y-3">
          {[1, 2].map(i => (
            <div key={i} className="card bg-white border border-slate-200 animate-pulse h-32 rounded-2xl" />
          ))}
        </div>
      ) : journeyData ? (
        <JourneyTracker
          journeyData={journeyData}
          onCheckIn={handleCheckIn}
          checkingInStepId={checkingInStepId}
        />
      ) : (
        <div className="card bg-white border border-slate-200 text-center py-12 rounded-2xl space-y-2">
          <Footprints className="w-12 h-12 text-[#125B50] mx-auto opacity-40" />
          <h3 className="text-sm font-bold text-slate-900">No Active Journey</h3>
          <p className="text-xs text-slate-500">
            Book an appointment or navigate to a department to initialize your journey.
          </p>
        </div>
      )}

      {/* Reset Confirmation Modal */}
      <AnimatePresence>
        {showResetModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
            <motion.div
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.96 }}
              className="w-full max-w-md bg-white rounded-3xl p-6 space-y-4 shadow-2xl border border-slate-100"
            >
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-teal-50 flex items-center justify-center text-[#125B50]">
                  <RotateCcw className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-sm text-slate-900">Reset Journey Progress?</h3>
                  <p className="text-[11px] text-slate-500">Restart all counter milestones</p>
                </div>
              </div>

              <p className="text-xs text-slate-600 leading-relaxed">
                This will reset your check-in timeline back to Step 1 (Registration Desk).
              </p>

              <div className="flex justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setShowResetModal(false)}
                  className="btn-secondary text-xs py-2 px-4 font-bold cursor-pointer"
                >
                  {t('btn.cancel', 'Cancel')}
                </button>
                <button
                  type="button"
                  onClick={handleResetConfirm}
                  className="btn-primary text-xs py-2 px-5 font-bold cursor-pointer"
                >
                  {t('journey.reset_btn', 'Confirm Reset')}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
