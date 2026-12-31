import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Stethoscope, User, FileText, CheckCircle2, Clock, Eye, Download,
  Send, RefreshCw, MessageSquare, AlertCircle, X, Check,
  ChevronDown, Search, Filter, FileCheck, ArrowRight, ShieldCheck,
  Loader2
} from 'lucide-react';
import toast from 'react-hot-toast';
import {
  getDoctors,
  getDoctorReports,
  markReportAsViewed,
  sendDoctorResponse,
  getDoctorLiveQueue,
  callNextPatient,
  updateQueueStatus,
  updateQueuePriority,
  updateDoctorAvailability,
  fetchReportBlobUrl,
  downloadReportFile,
  updateDoctorSchedule
} from '../lib/api';
import type { Doctor, MedicalReport, QueueEntry, DoctorAvailabilityRecord } from '../types';
import { useAuthStore } from '../store/authStore';
import { useLanguageStore } from '../store/languageStore';
import { useQueueRealtime } from '../hooks/useQueueRealtime';

const QUICK_RESPONSES = [
  'Parameters are within normal clinical ranges. Continue current medication as advised.',
  'Mild elevation noted in your report. Please continue prescribed treatment and repeat test in 2 weeks.',
  'Report reviewed. Please schedule an in-person follow-up consultation in OPD this week.',
  'Imaging study confirms joint effusion / mild tear. Avoid heavy weight bearing and apply cold compress.'
];

export default function DoctorDashboardPage() {
  const { user } = useAuthStore();
  const { t } = useLanguageStore();
  const [activeMainTab, setActiveMainTab] = useState<'queue' | 'reports' | 'schedule'>('queue');
  const [scheduleDays, setScheduleDays] = useState<string[]>([]);
  const [scheduleSlots, setScheduleSlots] = useState<string[]>([]);
  const [savingSchedule, setSavingSchedule] = useState(false);
  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [activeDoctor, setActiveDoctor] = useState<Doctor | null>(null);
  const [reports, setReports] = useState<MedicalReport[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterTab, setFilterTab] = useState<'new' | 'reviewed' | 'all'>('new');
  const [searchQuery, setSearchQuery] = useState('');

  // Queue state
  const [doctorQueue, setDoctorQueue] = useState<{
    availability?: DoctorAvailabilityRecord;
    currentlyServing: QueueEntry | null;
    waitingPatients: QueueEntry[];
    waitingCount: number;
    completedCount: number;
  }>({
    currentlyServing: null,
    waitingPatients: [],
    waitingCount: 0,
    completedCount: 0
  });
  const [callingNext, setCallingNext] = useState(false);
  const [actionLoadingId, setActionLoadingId] = useState<string | null>(null);

  // Active reviewing modal
  const [reviewingReport, setReviewingReport] = useState<MedicalReport | null>(null);
  const [reviewPreviewUrl, setReviewPreviewUrl] = useState<string | null>(null);
  const [responseText, setResponseText] = useState('');
  const [isSubmittingResponse, setIsSubmittingResponse] = useState(false);
  const [markingReviewedId, setMarkingReviewedId] = useState<string | null>(null);

  // Real-time Queue hook
  useQueueRealtime((event) => {
    if (activeDoctor && ['QUEUE_CHECKED_IN', 'PATIENT_CALLED', 'QUEUE_STATUS_CHANGED', 'PRIORITY_UPDATED', 'DOCTOR_STATUS_CHANGED'].includes(event.type)) {
      loadDoctorQueueData(activeDoctor.id);
    }
  });

  useEffect(() => {
    getDoctors()
      .then(res => {
        setDoctors(res.doctors);
        const targetDocId = user?.doctorId || 'dr_ananya_sharma';
        const defaultDoc =
          res.doctors.find(d => d.id === targetDocId) ||
          res.doctors.find(d => targetDocId && d.id.startsWith(targetDocId)) ||
          res.doctors.find(d => user?.name && d.name.toLowerCase().includes(user.name.toLowerCase())) ||
          res.doctors[0];
        setActiveDoctor(defaultDoc || null);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [user]);

  useEffect(() => {
    if (activeDoctor) {
      loadDoctorReports(activeDoctor.id);
      loadDoctorQueueData(activeDoctor.id);
      setScheduleDays(activeDoctor.availableDays || []);
      setScheduleSlots(activeDoctor.slots || []);
    }
  }, [activeDoctor]);

  const loadDoctorReports = async (doctorId: string) => {
    try {
      const res = await getDoctorReports(doctorId);
      setReports(res.reports || []);
    } catch {
      toast.error('Failed to load doctor reports');
    }
  };

  const loadDoctorQueueData = async (doctorId: string) => {
    try {
      const res = await getDoctorLiveQueue(doctorId);
      if (res.success) {
        setDoctorQueue({
          availability: res.availability,
          currentlyServing: res.currentlyServing || null,
          waitingPatients: res.waitingPatients || [],
          waitingCount: res.waitingCount || 0,
          completedCount: res.completedCount || 0
        });
      }
    } catch {}
  };

  const handleCallNext = async () => {
    if (!activeDoctor || callingNext) return;
    setCallingNext(true);
    try {
      const res = await callNextPatient(activeDoctor.id);
      if (res.success) {
        toast.success(`Token ${res.entry?.tokenNumber} called!`, { icon: '📢' });
        loadDoctorQueueData(activeDoctor.id);
      }
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'No patients waiting');
    } finally {
      setCallingNext(false);
    }
  };

  const handleUpdateStatus = async (entryId: string, status: string) => {
    setActionLoadingId(entryId);
    try {
      const res = await updateQueueStatus(entryId, status);
      if (res.success) {
        toast.success(`Patient marked as ${status}`);
        if (activeDoctor) loadDoctorQueueData(activeDoctor.id);
      }
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Status update failed');
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleUpdatePriority = async (entryId: string, priority: string) => {
    try {
      const res = await updateQueuePriority(entryId, priority);
      if (res.success) {
        toast.success(`Priority updated to ${priority}`);
        if (activeDoctor) loadDoctorQueueData(activeDoctor.id);
      }
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Priority update failed');
    }
  };

  const handleDoctorStatusChange = async (status: string) => {
    if (!activeDoctor) return;
    try {
      const res = await updateDoctorAvailability(status, activeDoctor.id);
      if (res.success) {
        toast.success(`Doctor status: ${status}`);
        loadDoctorQueueData(activeDoctor.id);
      }
    } catch {
      toast.error('Failed to update availability status');
    }
  };

  const handleOpenReview = async (report: MedicalReport) => {
    setReviewingReport(report);
    setResponseText(report.doctorResponse || '');
    if (reviewPreviewUrl?.startsWith('blob:')) {
      URL.revokeObjectURL(reviewPreviewUrl);
    }
    setReviewPreviewUrl(null);
    try {
      const url = await fetchReportBlobUrl(report.id, report.fileDataUrl);
      setReviewPreviewUrl(url);
    } catch {
      setReviewPreviewUrl(null);
    }
  };

  const handleCloseReview = () => {
    if (reviewPreviewUrl?.startsWith('blob:')) {
      URL.revokeObjectURL(reviewPreviewUrl);
    }
    setReviewPreviewUrl(null);
    setReviewingReport(null);
  };

  const handleDownloadReport = async (report: MedicalReport) => {
    try {
      await downloadReportFile(report.id, report.fileName, report.fileDataUrl);
      toast.success(`Downloading ${report.fileName}`);
    } catch {
      toast.error('Unable to download report file');
    }
  };

  const handleMarkAsReviewed = async (reportId: string) => {
    if (markingReviewedId) return;

    setMarkingReviewedId(reportId);
    try {
      const res = await markReportAsViewed(reportId);
      if (res.success && res.report) {
        toast.success('Report marked as reviewed');
        const updated = res.report;
        setReports(prev => prev.map(r => r.id === reportId ? updated : r));
        if (reviewingReport && reviewingReport.id === reportId) {
          setReviewingReport(updated);
        }
      }
    } catch (err: any) {
      toast.error('Could not update report status');
    } finally {
      setMarkingReviewedId(null);
    }
  };

  const handleSendResponse = async () => {
    if (!reviewingReport || !responseText.trim()) {
      toast.error('Please enter a clinical response before sending');
      return;
    }

    setIsSubmittingResponse(true);
    try {
      const res = await sendDoctorResponse(reviewingReport.id, {
        responseText: responseText.trim(),
        doctorName: activeDoctor?.name || 'Attending Physician'
      });

      if (res.success && res.report) {
        toast.success('Clinical response transmitted to patient!');
        const updated = res.report;
        setReports(prev => prev.map(r => r.id === reviewingReport.id ? updated : r));
        setReviewingReport(null);
        setResponseText('');
      }
    } catch {
      toast.error('Failed to send response');
    } finally {
      setIsSubmittingResponse(false);
    }
  };

  const isReportProcessed = (status?: string) => status === 'reviewed' || status === 'viewed';

  const filteredReports = reports.filter(r => {
    if (filterTab === 'new' && isReportProcessed(r.status)) return false;
    if (filterTab === 'reviewed' && !isReportProcessed(r.status)) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      return (
        r.patientName.toLowerCase().includes(q) ||
        r.fileName.toLowerCase().includes(q) ||
        r.reportType.toLowerCase().includes(q)
      );
    }
    return true;
  });

  return (
    <div className="min-h-screen bg-[#F4F7F6] p-4 sm:p-6 lg:p-8 space-y-6 max-w-6xl mx-auto text-slate-900">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#125B50] flex items-center justify-center text-white shadow-xs">
              <Stethoscope className="w-5 h-5" />
            </div>
            <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight">
              {t('doctor.title', 'Doctor Clinical Station')}
            </h1>
          </div>
          <p className="text-xs text-slate-500 font-medium mt-1">
            Real-time outpatient OPD queue management and diagnostic report reviews
          </p>
        </div>

        {/* Doctor Persona Switcher & Status */}
        <div className="flex items-center gap-3 flex-wrap">
          <div className="flex items-center gap-2">
            <label className="text-xs font-bold text-[#125B50]">{t('doctor.select_active', 'Doctor:')}</label>
            <select
              value={activeDoctor?.id || ''}
              onChange={e => {
                const doc = doctors.find(d => d.id === e.target.value);
                if (doc) setActiveDoctor(doc);
              }}
              className="input-base text-xs py-2 px-3 font-semibold w-auto"
            >
              {doctors.map(d => (
                <option key={d.id} value={d.id}>
                  {d.name} ({d.department})
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-1 bg-white p-1 rounded-xl border border-slate-200 shadow-xs">
            {(['AVAILABLE', 'ON_BREAK', 'OFFLINE'] as const).map(st => (
              <button
                key={st}
                onClick={() => handleDoctorStatusChange(st)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${
                  doctorQueue.availability?.status === st
                    ? st === 'AVAILABLE' ? 'bg-emerald-600 text-white shadow-xs' : st === 'ON_BREAK' ? 'bg-amber-500 text-white shadow-xs' : 'bg-slate-600 text-white'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                {st === 'AVAILABLE' ? '🟢 Available' : st === 'ON_BREAK' ? '☕ On Break' : '⚪ Offline'}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Main Top Navigation Tabs: Live OPD Queue vs Clinical Reports */}
      <div className="flex items-center gap-3 border-b border-slate-200 pb-2">
        <button
          onClick={() => setActiveMainTab('queue')}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-extrabold transition-all cursor-pointer ${
            activeMainTab === 'queue'
              ? 'bg-[#125B50] text-white shadow-xs'
              : 'bg-white text-slate-600 border border-slate-200 hover:border-slate-300'
          }`}
        >
          <Clock className="w-4 h-4" />
          <span>Live OPD Queue</span>
          {doctorQueue.waitingCount > 0 && (
            <span className="px-2 py-0.5 rounded-full text-[10px] bg-amber-400 text-amber-950 font-black">
              {doctorQueue.waitingCount} waiting
            </span>
          )}
        </button>

        <button
          onClick={() => setActiveMainTab('reports')}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-extrabold transition-all cursor-pointer ${
            activeMainTab === 'reports'
              ? 'bg-[#125B50] text-white shadow-xs'
              : 'bg-white text-slate-600 border border-slate-200 hover:border-slate-300'
          }`}
        >
          <FileText className="w-4 h-4" />
          <span>Diagnostic Reports Inbox</span>
          {reports.filter(r => r.status === 'new').length > 0 && (
            <span className="px-2 py-0.5 rounded-full text-[10px] bg-teal-500 text-white font-black">
              {reports.filter(r => r.status === 'new').length} new
            </span>
          )}
        </button>

        <button
          onClick={() => setActiveMainTab('schedule')}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-extrabold transition-all cursor-pointer ${
            activeMainTab === 'schedule'
              ? 'bg-[#125B50] text-white shadow-xs'
              : 'bg-white text-slate-600 border border-slate-200 hover:border-slate-300'
          }`}
        >
          <Clock className="w-4 h-4" />
          <span>My Schedule</span>
        </button>
      </div>

      {activeMainTab === 'schedule' && activeDoctor && (
        <div className="card bg-white border border-slate-200 p-6 rounded-2xl shadow-xs space-y-5 text-xs">
          <div>
            <h3 className="text-sm font-extrabold text-slate-900">Availability Schedule — {activeDoctor.name}</h3>
            <p className="text-slate-500 mt-0.5">Select the days and consultation slots persisted in PostgreSQL.</p>
          </div>
          <div className="space-y-2">
            <div className="font-bold text-slate-700">Available Days</div>
            <div className="flex flex-wrap gap-2">
              {['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'].map(day => {
                const active = scheduleDays.includes(day);
                return (
                  <button
                    key={day}
                    type="button"
                    onClick={() => setScheduleDays(prev => active ? prev.filter(d => d !== day) : [...prev, day])}
                    className={`px-3 py-1.5 rounded-xl font-bold border cursor-pointer ${
                      active ? 'bg-[#125B50] text-white border-[#125B50]' : 'bg-slate-50 text-slate-600 border-slate-200'
                    }`}
                  >
                    {day}
                  </button>
                );
              })}
            </div>
          </div>
          <div className="space-y-2">
            <div className="font-bold text-slate-700">Consultation Slots</div>
            <div className="flex flex-wrap gap-2">
              {['09:00 AM', '09:30 AM', '10:00 AM', '10:30 AM', '11:00 AM', '11:30 AM', '12:00 PM', '02:00 PM', '02:30 PM', '03:00 PM', '03:30 PM', '04:00 PM', '04:30 PM', '05:00 PM'].map(slot => {
                const active = scheduleSlots.includes(slot);
                return (
                  <button
                    key={slot}
                    type="button"
                    onClick={() => setScheduleSlots(prev => active ? prev.filter(s => s !== slot) : [...prev, slot])}
                    className={`px-3 py-1.5 rounded-xl font-bold border cursor-pointer ${
                      active ? 'bg-[#125B50] text-white border-[#125B50]' : 'bg-slate-50 text-slate-600 border-slate-200'
                    }`}
                  >
                    {slot}
                  </button>
                );
              })}
            </div>
          </div>
          <div className="flex justify-end pt-3 border-t border-slate-100">
            <button
              disabled={savingSchedule}
              onClick={async () => {
                setSavingSchedule(true);
                try {
                  await updateDoctorSchedule(activeDoctor.id, { availableDays: scheduleDays, slots: scheduleSlots });
                  toast.success('Schedule updated in PostgreSQL');
                } catch (err: any) {
                  toast.error(err.response?.data?.error || 'Failed to update schedule');
                } finally {
                  setSavingSchedule(false);
                }
              }}
              className="btn-primary text-xs py-2 px-5 font-bold cursor-pointer"
            >
              {savingSchedule ? 'Saving...' : 'Save Schedule'}
            </button>
          </div>
        </div>
      )}

      {/* ───────────────────────────────────────────────────────────────────────
          TAB 1: LIVE OPD QUEUE WORKFLOW
         ─────────────────────────────────────────────────────────────────────── */}
      {activeMainTab === 'queue' && (
        <div className="space-y-6">
          {/* Top Quick Action Bar */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-slate-200 shadow-xs">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-2xl bg-teal-50 flex items-center justify-center text-[#125B50] font-black text-xl">
                {activeDoctor?.room || '301'}
              </div>
              <div>
                <div className="text-sm font-extrabold text-slate-900">{activeDoctor?.name} · OPD Clinic</div>
                <div className="text-xs font-semibold text-[#125B50]">
                  Room {activeDoctor?.room || '301'}, Floor {activeDoctor?.floor || 3} · {activeDoctor?.department?.toUpperCase()}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <button
                onClick={handleCallNext}
                disabled={callingNext || doctorQueue.waitingCount === 0}
                className="btn-primary py-3 px-6 text-sm font-black flex items-center gap-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 disabled:cursor-not-allowed shadow-md cursor-pointer"
              >
                {callingNext ? <Loader2 className="w-4 h-4 animate-spin" /> : <ChevronDown className="w-4 h-4" />}
                <span>CALL NEXT PATIENT 📢</span>
              </button>
            </div>
          </div>

          {/* Currently Serving Patient Banner */}
          <div className="card bg-white p-6 rounded-3xl border border-slate-200 shadow-sm space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <span className="text-xs font-extrabold uppercase tracking-wider text-[#125B50]">
                CURRENTLY SERVING IN CLINIC
              </span>
              {doctorQueue.currentlyServing ? (
                <span className={`px-2.5 py-1 rounded-full text-xs font-black uppercase ${
                  doctorQueue.currentlyServing.status === 'CALLED'
                    ? 'bg-amber-100 text-amber-900 animate-pulse'
                    : 'bg-emerald-100 text-emerald-900'
                }`}>
                  {doctorQueue.currentlyServing.status}
                </span>
              ) : (
                <span className="text-xs text-slate-400 font-medium">Ready for next patient</span>
              )}
            </div>

            {doctorQueue.currentlyServing ? (
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
                <div className="space-y-1">
                  <div className="flex items-baseline gap-3">
                    <span className="text-4xl font-black text-[#125B50]">
                      {doctorQueue.currentlyServing.tokenNumber}
                    </span>
                    <span className="text-xl font-extrabold text-slate-900">
                      {doctorQueue.currentlyServing.patientName}
                    </span>
                  </div>
                  <div className="text-xs text-slate-500 font-medium">
                    Age: {doctorQueue.currentlyServing.patientAge || 38} · Gender: {doctorQueue.currentlyServing.patientGender || 'Male'} · Phone: {doctorQueue.currentlyServing.patientPhone || 'N/A'}
                  </div>
                  {doctorQueue.currentlyServing.notes && (
                    <div className="text-xs text-slate-700 bg-slate-50 p-2.5 rounded-xl border border-slate-100 mt-2">
                      <strong>Clinical Problem:</strong> {doctorQueue.currentlyServing.notes}
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                  {doctorQueue.currentlyServing.status === 'CALLED' && (
                    <button
                      onClick={() => handleUpdateStatus(doctorQueue.currentlyServing!.id, 'IN_CONSULTATION')}
                      disabled={actionLoadingId === doctorQueue.currentlyServing.id}
                      className="btn-primary py-2 px-4 text-xs font-bold bg-blue-600 hover:bg-blue-700 cursor-pointer"
                    >
                      Start Consultation
                    </button>
                  )}

                  <button
                    onClick={() => handleUpdateStatus(doctorQueue.currentlyServing!.id, 'COMPLETED')}
                    disabled={actionLoadingId === doctorQueue.currentlyServing.id}
                    className="btn-primary py-2 px-4 text-xs font-bold bg-emerald-600 hover:bg-emerald-700 cursor-pointer"
                  >
                    ✓ Complete Consultation
                  </button>

                  <button
                    onClick={() => handleUpdateStatus(doctorQueue.currentlyServing!.id, 'SKIPPED')}
                    disabled={actionLoadingId === doctorQueue.currentlyServing.id}
                    className="btn-secondary py-2 px-3 text-xs font-bold cursor-pointer"
                  >
                    Skip
                  </button>

                  <button
                    onClick={() => handleUpdateStatus(doctorQueue.currentlyServing!.id, 'NO_SHOW')}
                    disabled={actionLoadingId === doctorQueue.currentlyServing.id}
                    className="btn-cancel py-2 px-3 text-xs font-bold cursor-pointer"
                  >
                    No-Show
                  </button>
                </div>
              </div>
            ) : (
              <div className="text-center py-6 text-slate-400 text-xs font-medium">
                No patient currently in consultation. Click <strong>"CALL NEXT PATIENT"</strong> above to call the next person in line.
              </div>
            )}
          </div>

          {/* Next Patients in Waiting Line */}
          <div className="space-y-3">
            <div className="flex items-center justify-between text-xs font-bold text-slate-700 px-1">
              <span>WAITING QUEUE ({doctorQueue.waitingPatients.length})</span>
              <span className="text-slate-400 font-normal">Sorted by Priority & Check-in Timestamp</span>
            </div>

            {doctorQueue.waitingPatients.length === 0 ? (
              <div className="card bg-white p-8 text-center rounded-2xl border border-slate-200 text-slate-400 text-xs font-medium">
                No patients waiting in queue for this specialist.
              </div>
            ) : (
              <div className="space-y-2">
                {doctorQueue.waitingPatients.map((patient, index) => (
                  <div
                    key={patient.id}
                    className={`card bg-white p-4 rounded-2xl border transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-xs ${
                      patient.priority === 'EMERGENCY'
                        ? 'border-rose-400 bg-rose-50/30'
                        : patient.priority === 'PRIORITY'
                        ? 'border-amber-300 bg-amber-50/20'
                        : 'border-slate-200'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-xl bg-slate-100 flex items-center justify-center font-black text-xs text-slate-600">
                        #{index + 1}
                      </div>

                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-extrabold text-sm text-slate-900">{patient.tokenNumber}</span>
                          <span className="font-bold text-sm text-slate-800">{patient.patientName}</span>
                          <span className={`px-2 py-0.5 rounded text-[10px] font-black ${
                            patient.priority === 'EMERGENCY'
                              ? 'bg-rose-600 text-white'
                              : patient.priority === 'PRIORITY'
                              ? 'bg-amber-500 text-white'
                              : 'bg-slate-100 text-slate-600'
                          }`}>
                            {patient.priority}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          Checked in at {new Date(patient.checkedInAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} · Est. Wait: ~{patient.estimatedWaitMinutes || 10}m
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 self-end sm:self-center">
                      <select
                        value={patient.priority}
                        onChange={e => handleUpdatePriority(patient.id, e.target.value)}
                        className="input-base text-[11px] py-1 px-2 font-bold w-auto"
                      >
                        <option value="NORMAL">Normal</option>
                        <option value="PRIORITY">Priority</option>
                        <option value="EMERGENCY">Emergency</option>
                      </select>

                      <button
                        onClick={() => handleUpdateStatus(patient.id, 'CALLED')}
                        className="btn-primary py-1.5 px-3 text-xs font-bold cursor-pointer"
                      >
                        Call Patient
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ───────────────────────────────────────────────────────────────────────
          TAB 2: CLINICAL DIAGNOSTIC REPORTS
         ─────────────────────────────────────────────────────────────────────── */}
      {activeMainTab === 'reports' && (
        <div className="space-y-4">
          {/* Stats and Filter Bar */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              {(['new', 'reviewed', 'all'] as const).map(tab => (
                <button
                  key={tab}
                  onClick={() => setFilterTab(tab)}
                  className={`px-4 py-2 rounded-xl text-xs font-bold capitalize transition-all cursor-pointer ${
                    filterTab === tab
                      ? 'bg-[#125B50] text-white shadow-xs'
                      : 'bg-white text-slate-600 border border-slate-200 hover:border-slate-300'
                  }`}
                >
                  {tab === 'new' ? t('doctor.tab_new', 'Pending Review') : tab === 'reviewed' ? t('doctor.tab_reviewed', 'Reviewed') : t('doctor.tab_all', 'All Reports')}
                </button>
              ))}
            </div>

            <div className="relative w-full sm:w-64">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder={t('doctor.search_placeholder', 'Search patient or test...')}
                className="input-base text-xs pl-9"
              />
            </div>
          </div>

          {/* Reports List */}
          {loading ? (
            <div className="space-y-3">
              {[1, 2].map(i => (
                <div key={i} className="card bg-white border border-slate-200 animate-pulse h-32 rounded-2xl" />
              ))}
            </div>
          ) : filteredReports.length === 0 ? (
            <div className="card bg-white border border-slate-200 text-center py-12 rounded-2xl space-y-2">
              <FileCheck className="w-12 h-12 text-[#125B50] mx-auto opacity-40" />
              <h3 className="text-sm font-bold text-slate-900">No Reports in this Queue</h3>
              <p className="text-xs text-slate-500">
                All diagnostic documents for this specialist have been processed.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {filteredReports.map(report => (
                <div
                  key={report.id}
                  className="card bg-white border border-slate-200 p-5 rounded-2xl shadow-xs space-y-3.5"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-start gap-3">
                      <div className="w-10 h-10 rounded-xl bg-teal-50 flex items-center justify-center text-[#125B50] flex-shrink-0">
                        <FileText className="w-5 h-5" />
                      </div>
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-extrabold text-sm text-slate-900">{report.patientName}</span>
                          <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                            isReportProcessed(report.status)
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-amber-100 text-amber-800'
                          }`}>
                            {isReportProcessed(report.status) ? 'Reviewed' : 'Pending'}
                          </span>
                        </div>
                        <div className="text-xs font-bold text-[#125B50] mt-0.5">{report.reportType} ({report.fileName})</div>
                        <div className="text-[11px] text-slate-400">
                          Received: {new Date(report.sharedTimestamp).toLocaleDateString()}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 self-start sm:self-auto">
                      <button
                        onClick={() => handleDownloadReport(report)}
                        className="btn-secondary text-xs py-1.5 px-3 font-semibold flex items-center gap-1 cursor-pointer"
                        title="Download Original Report"
                      >
                        <Download className="w-3.5 h-3.5" /> File
                      </button>
                      {!isReportProcessed(report.status) && (
                        <button
                          onClick={() => handleMarkAsReviewed(report.id)}
                          disabled={markingReviewedId === report.id}
                          className="btn-secondary text-xs py-1.5 px-3 font-semibold cursor-pointer"
                        >
                          Mark Reviewed
                        </button>
                      )}
                      <button
                        onClick={() => handleOpenReview(report)}
                        className="btn-primary text-xs py-1.5 px-3 font-semibold cursor-pointer"
                      >
                        Clinical Review →
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Review Modal */}
      <AnimatePresence>
        {reviewingReport && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs overflow-y-auto">
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 12 }}
              className="w-full max-w-3xl bg-white rounded-3xl shadow-2xl overflow-hidden my-6 border border-slate-100"
            >
              <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 bg-[#125B50] text-white">
                <div>
                  <h2 className="text-base font-bold text-white">
                    {t('doctor.modal_title', 'Clinical Review')}: {reviewingReport.patientName}
                  </h2>
                  <p className="text-[11px] text-teal-100">
                    {reviewingReport.reportType} · {reviewingReport.fileName}
                  </p>
                </div>
                <button
                  onClick={handleCloseReview}
                  className="p-1.5 text-teal-100 hover:text-white rounded-lg cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="p-6 space-y-4 max-h-[70vh] overflow-y-auto text-xs">
                {/* Original Attached Document Preview & Download */}
                <div className="card bg-white border border-slate-200 p-4 rounded-xl space-y-2">
                  <div className="flex items-center justify-between">
                    <div className="font-bold text-slate-900 flex items-center gap-2">
                      <FileText className="w-4 h-4 text-[#125B50]" />
                      <span>Original Document: {reviewingReport.fileName}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDownloadReport(reviewingReport)}
                      className="inline-flex items-center gap-1 text-[11px] font-bold text-[#125B50] hover:underline cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" /> Download File
                    </button>
                  </div>
                  {reviewPreviewUrl && (reviewingReport.fileType?.startsWith('image/') || reviewPreviewUrl.startsWith('data:image/')) ? (
                    <div className="rounded-xl overflow-hidden border border-slate-200 bg-slate-950 flex items-center justify-center p-2 max-h-64">
                      <img src={reviewPreviewUrl} alt={reviewingReport.fileName} className="max-h-56 object-contain rounded-lg" />
                    </div>
                  ) : reviewPreviewUrl && reviewingReport.fileType === 'application/pdf' ? (
                    <iframe
                      src={reviewPreviewUrl}
                      title={reviewingReport.fileName}
                      className="w-full h-56 rounded-xl border border-slate-200 bg-slate-50"
                    />
                  ) : (
                    <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg text-slate-500 text-[11px]">
                      Click <strong>Download File</strong> above to inspect the original attachment ({reviewingReport.fileSize || 'Medical Report'}).
                    </div>
                  )}
                </div>

                {reviewingReport.aiSummary?.summaryText && (
                  <div className="card bg-teal-50/50 border border-teal-100 p-3 rounded-xl text-slate-700 leading-relaxed">
                    <div className="font-bold text-[#125B50] mb-1">AI Preliminary Summary (Clinician Verification Required)</div>
                    <p>{reviewingReport.aiSummary.summaryText}</p>
                  </div>
                )}
                {reviewingReport.aiSummary?.keyFindings && reviewingReport.aiSummary.keyFindings.length > 0 && (
                  <div className="card bg-slate-50 border border-slate-200 p-4 rounded-xl space-y-2">
                    <div className="font-bold text-slate-900">{t('records.parameters_breakdown', 'Verified Test Parameters')}</div>
                    <table className="w-full text-xs text-left">
                      <thead>
                        <tr className="border-b border-slate-200 text-slate-400 font-bold">
                          <th className="pb-1.5">Parameter</th>
                          <th className="pb-1.5">Observed</th>
                          <th className="pb-1.5">Reference</th>
                          <th className="pb-1.5 text-right">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {reviewingReport.aiSummary.keyFindings.map((f, i) => (
                          <tr key={i}>
                            <td className="py-2 font-semibold text-slate-900">{f.parameter}</td>
                            <td className="py-2 font-black text-[#125B50]">{f.value}</td>
                            <td className="py-2 text-slate-500">{f.referenceRange}</td>
                            <td className="py-2 text-right">
                              <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-emerald-100 text-emerald-800">
                                {f.status}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                <div className="space-y-1.5">
                  <label className="font-bold text-slate-900">{t('doctor.quick_templates', 'Quick Response Templates')}:</label>
                  <div className="flex flex-wrap gap-1.5">
                    {QUICK_RESPONSES.map((tmpl, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => setResponseText(tmpl)}
                        className="text-left text-[11px] p-2.5 rounded-lg bg-slate-50 border border-slate-200 text-slate-700 hover:bg-slate-100 font-medium cursor-pointer"
                      >
                        "{tmpl.slice(0, 50)}..."
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="font-bold text-slate-900">{t('doctor.advisory_label', 'Clinical Assessment & Advice')}:</label>
                  <textarea
                    rows={4}
                    value={responseText}
                    onChange={e => setResponseText(e.target.value)}
                    placeholder={t('doctor.advisory_placeholder', 'Enter clinical assessment, guidance, or next steps for the patient...')}
                    className="input-base text-xs resize-none"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 p-4 border-t border-slate-100 bg-slate-50">
                <button
                  type="button"
                  onClick={handleCloseReview}
                  className="btn-secondary text-xs py-2 px-4 font-bold cursor-pointer"
                >
                  {t('btn.cancel', 'Cancel')}
                </button>
                <button
                  type="button"
                  onClick={handleSendResponse}
                  disabled={isSubmittingResponse || !responseText.trim()}
                  className="btn-primary text-xs py-2 px-6 font-bold flex items-center gap-2 cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{isSubmittingResponse ? t('doctor.sending', 'Sending...') : t('doctor.send_advisory_btn', 'Send Clinical Response')}</span>
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
