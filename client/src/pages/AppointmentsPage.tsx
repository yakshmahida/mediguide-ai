import React, { useEffect, useState, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Calendar, MapPin, Clock, User, AlertCircle, Navigation, Phone,
  Plus, X, CheckCircle2, Stethoscope, Building2, FileText,
  ShieldCheck, Loader2, Ban, ArrowRight
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  getAppointments,
  getDepartments,
  getDoctors,
  getAppointmentSlots,
  bookAppointment,
  cancelAppointment,
  updateAppointmentStatus,
  getMyQueue,
  checkInQueue
} from '../lib/api';
import type { Appointment, Department, Doctor, QueueEntry } from '../types';
import { useAuthStore } from '../store/authStore';
import { useLanguageStore } from '../store/languageStore';
import { useQueueRealtime } from '../hooks/useQueueRealtime';

const STANDARD_TIME_SLOTS = [
  '09:00 AM',
  '09:30 AM',
  '10:00 AM',
  '10:30 AM',
  '11:00 AM',
  '11:30 AM',
  '12:00 PM',
  '02:00 PM',
  '02:30 PM',
  '03:00 PM',
  '03:30 PM',
  '04:00 PM',
  '04:30 PM',
  '05:00 PM'
];

function AppointmentCard({
  apt,
  index,
  onCancel,
  onCheckIn,
  onUpdateStatus,
  activeQueueEntry,
  checkingIn,
  isDoctor
}: {
  apt: Appointment;
  index: number;
  onCancel: (id: string) => void;
  onCheckIn: (apt: Appointment) => void;
  onUpdateStatus?: (id: string, status: 'Confirmed' | 'Pending' | 'Completed' | 'Cancelled') => Promise<void>;
  activeQueueEntry: QueueEntry | null;
  checkingIn: boolean;
  isDoctor?: boolean;
}) {
  const navigate = useNavigate();
  const { t } = useLanguageStore();
  const [cancelling, setCancelling] = useState(false);
  const [updating, setUpdating] = useState(false);

  const isToday = apt.date === 'TODAY' || apt.date === new Date().toISOString().split('T')[0];
  const delay = apt.estimatedDelay > 0;
  const isCancelled = apt.status === 'Cancelled';
  const isCompleted = apt.status === 'Completed';
  const isCheckedIn = (activeQueueEntry?.appointmentId === apt.id || (isToday && activeQueueEntry?.doctorId === apt.doctorId)) &&
    ['WAITING', 'CALLED', 'IN_CONSULTATION'].includes(activeQueueEntry?.status || '');

  const handleCancelClick = async () => {
    if (isCancelled) return;
    const confirm = window.confirm(
      isDoctor
        ? `Are you sure you want to cancel this consultation for ${apt.patientName || 'this patient'}?`
        : t('appointments.cancel_confirm_msg', `Are you sure you want to cancel your appointment with ${apt.doctorName}?`).replace('{doctor}', apt.doctorName)
    );
    if (!confirm) return;

    setCancelling(true);
    try {
      await onCancel(apt.id);
    } finally {
      setCancelling(false);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: index * 0.04 }}
      className={`card bg-white p-5 rounded-2xl border transition-all ${isCancelled
          ? 'border-rose-200 bg-rose-50/30 opacity-75'
          : isCompleted
            ? 'border-emerald-200 bg-emerald-50/20 shadow-xs'
            : isCheckedIn
              ? 'border-emerald-400 bg-emerald-50/20 shadow-md ring-2 ring-emerald-500/20'
              : isToday
                ? 'border-[#125B50]/30 shadow-md ring-1 ring-[#125B50]/20'
                : 'border-slate-200 hover:border-slate-300 shadow-xs'
        }`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap mb-2">
            {isToday && !isCancelled && !isCompleted && (
              <span className="badge-today">
                {t('appointments.today_visit', "Today's Visit")}
              </span>
            )}
            {isCheckedIn && (
              <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full bg-emerald-600 text-white">
                <CheckCircle2 className="w-3 h-3" /> Checked In ({activeQueueEntry?.tokenNumber})
              </span>
            )}
            <span className={
              isCancelled
                ? 'badge-cancelled'
                : isCompleted
                  ? 'inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800'
                  : 'badge-confirmed'
            }>
              {isCancelled ? t('appointments.status_cancelled', 'Cancelled') : isCompleted ? 'Completed' : (apt.status || t('appointments.status_confirmed', 'Confirmed'))}
            </span>
            <span className="text-[10px] text-slate-400 font-semibold">ID: {apt.id}</span>
          </div>

          {isDoctor ? (
            <>
              <h3 className="font-extrabold text-slate-900 text-base flex items-center gap-2">
                <User className="w-4 h-4 text-[#125B50]" />
                <span>{apt.patientName || 'Patient'}</span>
                {apt.patientId && (
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-slate-100 text-slate-700">
                    ID: {apt.patientId}
                  </span>
                )}
              </h3>
              <div className="text-xs font-bold text-[#125B50] mt-0.5">
                {apt.type || 'Consultation'} · {apt.departmentName || apt.department}
              </div>
            </>
          ) : (
            <>
              <h3 className="font-extrabold text-slate-900 text-base flex items-center gap-2">
                <User className="w-4 h-4 text-[#125B50]" />
                {apt.doctorName}
              </h3>
              <div className="text-xs font-bold text-[#125B50] mt-0.5">{apt.departmentName || apt.department}</div>
            </>
          )}

          {apt.problem && (
            <div className="text-xs text-slate-600 mt-2.5 bg-slate-50 p-3 rounded-xl border border-slate-100 font-medium">
              <strong className="text-slate-900 font-bold">{isDoctor ? 'Chief Complaint / Reason:' : t('appointments.reason', 'Reason:')}</strong> {apt.problem}
            </div>
          )}

          {isDoctor && apt.phone && (
            <div className="flex items-center gap-1.5 text-xs text-slate-500 font-medium mt-2">
              <Phone className="w-3.5 h-3.5 text-[#125B50]" />
              <span>Patient Contact: {apt.phone}</span>
            </div>
          )}
        </div>

        <div className="text-right flex-shrink-0">
          <div className="text-[#125B50] font-black text-lg">{apt.time || apt.timeSlot}</div>
          <div className="text-xs font-bold text-slate-500 mt-0.5">{t('appointments.token', 'Token #')}{apt.tokenNumber}</div>
        </div>
      </div>

      <div className="mt-4 space-y-1.5 pt-3.5 border-t border-slate-100 text-xs text-slate-600 font-medium">
        <div className="flex items-center gap-2">
          <MapPin className="w-3.5 h-3.5 text-[#125B50] flex-shrink-0" />
          <span>{t('appointments.room', 'Room')} {apt.room}, {t('appointments.floor', 'Floor')} {apt.floor === 0 ? 'G (Ground)' : apt.floor} — {t('appointments.counter', 'Counter')} {apt.counter}</span>
        </div>
        <div className="flex items-center gap-2">
          <Calendar className="w-3.5 h-3.5 text-slate-400 flex-shrink-0" />
          <span>{apt.displayDate || apt.date}</span>
        </div>
        {delay && (
          <div className="flex items-center gap-2 text-xs font-semibold text-amber-800 bg-amber-50 border border-amber-200 rounded-xl p-2.5 mt-2">
            <Clock className="w-4 h-4 text-amber-600 flex-shrink-0" />
            <span>{t('appointments.est_queue_delay', 'Estimated queue delay:')} ~{apt.estimatedDelay} min</span>
          </div>
        )}
      </div>

      {/* Action buttons */}
      <div className="mt-4 pt-3.5 border-t border-slate-100 flex items-center justify-between gap-3 flex-wrap">
        {!isCancelled ? (
          isDoctor ? (
            <div className="flex flex-wrap items-center gap-2 w-full">
              {!isCompleted && onUpdateStatus && (
                <button
                  onClick={async () => {
                    setUpdating(true);
                    try {
                      await onUpdateStatus(apt.id, 'Completed');
                    } finally {
                      setUpdating(false);
                    }
                  }}
                  disabled={updating}
                  className="btn-primary py-1.5 px-3 text-xs font-bold bg-emerald-600 hover:bg-emerald-700 flex items-center justify-center gap-1.5 cursor-pointer shadow-xs"
                >
                  {updating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
                  <span>Mark Completed</span>
                </button>
              )}
              <button
                onClick={() => navigate('/doctor')}
                className="btn-primary py-1.5 px-3 text-xs font-bold cursor-pointer bg-[#125B50] hover:bg-[#0e483f] flex items-center justify-center gap-1.5 shadow-xs"
              >
                <Stethoscope className="w-3.5 h-3.5" />
                <span>Open OPD Queue</span>
              </button>
              <button
                onClick={() => navigate('/navigation', { state: { targetRoom: apt.room, targetDepartment: apt.departmentName || apt.department } })}
                className="btn-secondary py-1.5 px-3 text-xs font-bold cursor-pointer flex items-center justify-center gap-1.5 shadow-xs"
              >
                <Navigation className="w-3.5 h-3.5" />
                <span>{t('appointments.navigate_btn', 'Navigate to Clinic')}</span>
              </button>
              {!isCompleted && (
                <button
                  onClick={handleCancelClick}
                  disabled={cancelling}
                  className="btn-cancel py-1.5 px-3 text-xs font-bold cursor-pointer flex items-center justify-center gap-1.5 shadow-xs ml-auto"
                  title="Cancel consultation"
                >
                  {cancelling ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Ban className="w-3.5 h-3.5" />}
                  <span>Cancel</span>
                </button>
              )}
            </div>
          ) : (
            <>
              {isToday && !isCheckedIn && (
                <button
                  onClick={() => onCheckIn(apt)}
                  disabled={checkingIn}
                  className="btn-primary flex-1 py-2 text-xs font-bold cursor-pointer bg-emerald-600 hover:bg-emerald-700 flex items-center justify-center gap-1.5"
                >
                  {checkingIn ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
                  <span>Check In for OPD</span>
                </button>
              )}
              <button
                onClick={() => navigate('/navigation', { state: { targetRoom: apt.room, targetDepartment: apt.departmentName || apt.department } })}
                className="btn-primary flex-1 py-2 text-xs font-bold cursor-pointer"
              >
                <Navigation className="w-3.5 h-3.5" /> {t('appointments.navigate_btn', 'Navigate to Clinic')}
              </button>
              <button
                onClick={handleCancelClick}
                disabled={cancelling}
                className="btn-cancel cursor-pointer"
                title="Cancel appointment"
              >
                {cancelling ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Ban className="w-3.5 h-3.5" />}
                <span>{t('appointments.cancel_btn', 'Cancel')}</span>
              </button>
            </>
          )
        ) : (
          <div className="text-xs font-semibold text-rose-600 flex items-center gap-1.5 py-1">
            <Ban className="w-4 h-4" /> {t('appointments.cancelled_notice', 'This appointment has been cancelled.')}
          </div>
        )}
      </div>
    </motion.div>
  );
}

export default function AppointmentsPage() {
  const { user } = useAuthStore();
  const navigate = useNavigate();

  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [activeQueueEntry, setActiveQueueEntry] = useState<QueueEntry | null>(null);
  const [queueHistory, setQueueHistory] = useState<QueueEntry[]>([]);
  const [checkingInId, setCheckingInId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  // Booking Modal State
  const [isBookingOpen, setIsBookingOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [confirmedAppointment, setConfirmedAppointment] = useState<Appointment | null>(null);

  // Form State
  const defaultPhone = user?.phone ? user.phone.replace(/[^0-9]/g, '').slice(-10) : '9876511223';
  const [fullName, setFullName] = useState(user?.name || 'Rahul Sharma');
  const [phone, setPhone] = useState(defaultPhone);
  const [email, setEmail] = useState(user?.email || 'patientA@demo.com');
  const [problem, setProblem] = useState('');
  const [selectedDeptId, setSelectedDeptId] = useState('');
  const [selectedDoctorId, setSelectedDoctorId] = useState('');
  const [selectedDate, setSelectedDate] = useState(() => {
    const today = new Date();
    const year = today.getFullYear();
    const month = String(today.getMonth() + 1).padStart(2, '0');
    const day = String(today.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  });
  const [selectedTimeSlot, setSelectedTimeSlot] = useState('');

  // Slots loading state
  const [availableSlots, setAvailableSlots] = useState<Array<{ slot: string; available: boolean; isBooked: boolean }>>([]);
  const [loadingSlots, setLoadingSlots] = useState(false);

  // Real-time Queue updates listener
  useQueueRealtime((event) => {
    if (['QUEUE_CHECKED_IN', 'PATIENT_CALLED', 'QUEUE_STATUS_CHANGED', 'PRIORITY_UPDATED', 'DOCTOR_STATUS_CHANGED'].includes(event.type)) {
      loadQueueData();
      if (event.type === 'PATIENT_CALLED' && activeQueueEntry && event.payload?.entry?.id === activeQueueEntry.id) {
        toast.success(`🚨 YOUR TOKEN ${activeQueueEntry.tokenNumber} IS CALLED! Please proceed to ${event.payload.roomNumber || activeQueueEntry.roomNumber}`, {
          duration: 10000,
          icon: '🚨'
        });
      }
    }
  });

  useEffect(() => {
    loadData();
    loadQueueData();
  }, []);

  const loadQueueData = async () => {
    try {
      const qRes = await getMyQueue();
      if (qRes.success) {
        setActiveQueueEntry(qRes.activeEntry || null);
        setQueueHistory(qRes.history || []);
      }
    } catch { }
  };

  const loadData = async () => {
    setLoading(true);
    try {
      const [aptRes, deptRes, docRes] = await Promise.all([
        getAppointments(),
        getDepartments(),
        getDoctors()
      ]);
      setAppointments(aptRes.appointments || []);
      setDepartments(deptRes.departments || []);
      setDoctors(docRes.doctors || []);

      if (deptRes.departments?.length > 0 && !selectedDeptId) {
        setSelectedDeptId(deptRes.departments[0].id);
      }
    } catch (err) {
      console.error('Error loading appointments data:', err);
    } finally {
      setLoading(false);
    }
  };

  // Doctors belonging to the selected department (memoized to eliminate unnecessary re-renders)
  const filteredDoctors = useMemo(() => doctors.filter(doc =>
    doc.department === selectedDeptId ||
    doc.department?.toLowerCase() === selectedDeptId?.toLowerCase()
  ), [doctors, selectedDeptId]);

  // When selected department changes, select first doctor
  useEffect(() => {
    if (filteredDoctors.length > 0) {
      const exists = filteredDoctors.some(d => d.id === selectedDoctorId);
      if (!exists) {
        setSelectedDoctorId(filteredDoctors[0].id);
      }
    } else {
      setSelectedDoctorId('');
    }
  }, [selectedDeptId, filteredDoctors, selectedDoctorId]);

  // Fetch slot availability whenever doctor or date changes
  useEffect(() => {
    if (!selectedDoctorId || !selectedDate) {
      setAvailableSlots(STANDARD_TIME_SLOTS.map(slot => ({ slot, available: true, isBooked: false })));
      return;
    }

    setLoadingSlots(true);
    getAppointmentSlots(selectedDoctorId, selectedDate)
      .then(res => {
        setAvailableSlots(res.slots || []);
        const currentSlotObj = res.slots?.find(s => s.slot === selectedTimeSlot);
        if (currentSlotObj && !currentSlotObj.available) {
          setSelectedTimeSlot('');
        }
      })
      .catch(err => {
        console.error('Failed to load slots:', err);
        setAvailableSlots(STANDARD_TIME_SLOTS.map(slot => ({ slot, available: true, isBooked: false })));
      })
      .finally(() => setLoadingSlots(false));
  }, [selectedDoctorId, selectedDate]);

  const handleOpenBooking = () => {
    if (user?.name) setFullName(user.name);
    if (user?.email) setEmail(user.email);
    if (user?.phone) {
      const digits = user.phone.replace(/[^0-9]/g, '').slice(-10);
      if (digits.length === 10) setPhone(digits);
    }
    setIsBookingOpen(true);
    setConfirmedAppointment(null);
  };

  const handleBookSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;

    if (!fullName.trim() || fullName.trim().length < 2) {
      toast.error('Please enter a valid full name.');
      return;
    }

    const cleanPhone = phone.replace(/[\s\-()]/g, '');
    const indianPhoneRegex = /^(?:\+91|91|0)?[6-9]\d{9}$/;
    if (!cleanPhone || !indianPhoneRegex.test(cleanPhone)) {
      toast.error('Please enter a valid 10-digit mobile number.');
      return;
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!email.trim() || !emailRegex.test(email.trim())) {
      toast.error('Please enter a valid email address.');
      return;
    }

    if (!problem.trim() || problem.trim().length < 3) {
      toast.error('Please describe the problem or reason for your visit.');
      return;
    }

    if (!selectedDeptId) {
      toast.error('Please select a department.');
      return;
    }

    if (!selectedDoctorId) {
      toast.error('Please select an attending doctor.');
      return;
    }

    if (!selectedDate) {
      toast.error('Please select an appointment date.');
      return;
    }

    if (!selectedTimeSlot) {
      toast.error('Please select an available time slot.');
      return;
    }

    setSubmitting(true);

    try {
      const response = await bookAppointment({
        patientName: fullName.trim(),
        phone: cleanPhone,
        email: email.trim(),
        problem: problem.trim(),
        departmentId: selectedDeptId,
        doctorId: selectedDoctorId,
        date: selectedDate,
        timeSlot: selectedTimeSlot
      });

      if (response.success && response.appointment) {
        toast.success('Appointment Confirmed!');
        setConfirmedAppointment(response.appointment);
        setAppointments(prev => [response.appointment, ...prev]);
        setProblem('');
        setSelectedTimeSlot('');
      }
    } catch (err: any) {
      const errMsg = err.response?.data?.error || 'Failed to book appointment. Please try another slot.';
      toast.error(errMsg);
    } finally {
      setSubmitting(false);
    }
  };

  const handleCheckIn = async (apt: Appointment) => {
    setCheckingInId(apt.id);
    try {
      const res = await checkInQueue({
        appointmentId: apt.id,
        patientName: user?.name || apt.patientName || 'Patient',
        patientPhone: apt.phone,
        doctorId: apt.doctorId,
        doctorName: apt.doctorName,
        departmentId: apt.department,
        departmentName: apt.departmentName,
        roomNumber: apt.room,
        floor: apt.floor,
        counter: apt.counter,
        notes: apt.problem
      });

      if (res.success && res.entry) {
        toast.success(`Check-in Confirmed! Token: ${res.entry.tokenNumber}`);
        setActiveQueueEntry(res.entry);
        loadQueueData();
      }
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Check-in failed. Please contact reception.');
    } finally {
      setCheckingInId(null);
    }
  };

  const handleCancelAppointment = async (id: string) => {
    try {
      const res = await cancelAppointment(id);
      if (res.success) {
        toast.success('Appointment cancelled. Time slot released.');
        setAppointments(prev => prev.map(a => a.id === id ? { ...a, status: 'Cancelled' } : a));
        if (selectedDoctorId && selectedDate) {
          getAppointmentSlots(selectedDoctorId, selectedDate).then(r => setAvailableSlots(r.slots || []));
        }
      }
    } catch {
      toast.error('Failed to cancel appointment. Please try again.');
    }
  };

  const handleUpdateStatus = async (id: string, newStatus: 'Confirmed' | 'Pending' | 'Completed' | 'Cancelled') => {
    try {
      const res = await updateAppointmentStatus(id, newStatus);
      if (res.success) {
        toast.success(`Appointment marked as ${newStatus}`);
        setAppointments(prev => prev.map(a => a.id === id ? { ...a, status: newStatus } : a));
      }
    } catch (err: any) {
      toast.error(err.response?.data?.error || `Failed to update appointment status to ${newStatus}`);
    }
  };

  const todayMinDate = new Date().toISOString().split('T')[0];
  const { t } = useLanguageStore();
  const isDoctor = user?.role?.toLowerCase() === 'doctor';

  return (
    <div className="min-h-screen bg-[#F4F7F6] p-4 sm:p-6 lg:p-8 space-y-6 max-w-5xl mx-auto text-slate-900">
      {/* 1. Header & Action */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#125B50] flex items-center justify-center text-white shadow-xs">
              <Calendar className="w-5 h-5" />
            </div>
            <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight">
              {isDoctor ? 'Doctor Appointments & Consultations' : t('appointments.title', 'Hospital Appointments')}
            </h1>
          </div>
          <p className="text-xs text-slate-500 font-medium mt-1">
            {isDoctor
              ? 'View your assigned patient consultations, daily appointment roster, and clinic tokens'
              : t('appointments.subtitle', 'Book outpatient consultations, manage tokens, and view upcoming clinic visits')}
          </p>
        </div>

        {isDoctor ? (
          <div className="flex items-center gap-2">
            <button
              onClick={() => navigate('/doctor')}
              className="btn-primary text-xs font-bold py-2.5 px-4 rounded-xl flex items-center gap-2 shadow-xs cursor-pointer"
            >
              <Stethoscope className="w-4 h-4" />
              <span>Doctor OPD Queue</span>
            </button>
            <button
              onClick={() => navigate('/patients')}
              className="btn-secondary text-xs font-bold py-2.5 px-4 rounded-xl flex items-center gap-2 shadow-xs cursor-pointer"
            >
              <User className="w-4 h-4" />
              <span>Patient Directory</span>
            </button>
          </div>
        ) : (
          <button
            onClick={handleOpenBooking}
            className="btn-primary text-xs font-bold py-2.5 px-4 rounded-xl flex items-center gap-2 shadow-xs group cursor-pointer"
          >
            <Plus className="w-4 h-4 group-hover:rotate-90 transition-transform" />
            <span>{t('appointments.book_btn', 'Book New Appointment')}</span>
          </button>
        )}
      </div>

      {/* 2. REAL-TIME LIVE QUEUE WIDGET (When active checked-in token exists for patient) */}
      {!isDoctor && activeQueueEntry && (
        <motion.div
          initial={{ opacity: 0, scale: 0.98 }}
          animate={{ opacity: 1, scale: 1 }}
          className={`p-6 rounded-3xl border shadow-lg transition-all ${activeQueueEntry.status === 'CALLED'
              ? 'bg-amber-500/10 border-amber-500 ring-4 ring-amber-400/30 text-slate-900'
              : activeQueueEntry.status === 'IN_CONSULTATION'
                ? 'bg-emerald-500/10 border-emerald-500 ring-2 ring-emerald-400/20 text-slate-900'
                : 'bg-white border-[#125B50]/30 shadow-md text-slate-900'
            }`}
        >
          {activeQueueEntry.status === 'CALLED' && (
            <div className="mb-4 bg-amber-500 text-white font-extrabold px-4 py-2.5 rounded-2xl flex items-center justify-between text-xs sm:text-sm animate-bounce shadow-md">
              <div className="flex items-center gap-2">
                <AlertCircle className="w-5 h-5" />
                <span>YOUR TOKEN HAS BEEN CALLED! Please proceed to {activeQueueEntry.roomNumber} immediately.</span>
              </div>
              <button
                onClick={() => navigate('/navigation', { state: { targetRoom: activeQueueEntry.roomNumber, targetDepartment: activeQueueEntry.departmentName } })}
                className="bg-white text-amber-800 px-3 py-1 rounded-xl font-black text-xs hover:bg-amber-50 cursor-pointer"
              >
                Navigate Now →
              </button>
            </div>
          )}

          <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div>
              <div className="flex items-center gap-2 flex-wrap mb-1">
                <span className="text-[10px] font-black uppercase tracking-wider px-2.5 py-1 rounded-full bg-[#125B50] text-white">
                  Live OPD Queue Token
                </span>
                <span className={`text-[11px] font-bold px-2.5 py-1 rounded-full ${activeQueueEntry.status === 'CALLED'
                    ? 'bg-amber-500 text-white font-black'
                    : activeQueueEntry.status === 'IN_CONSULTATION'
                      ? 'bg-emerald-600 text-white'
                      : 'bg-slate-100 text-slate-700'
                  }`}>
                  Status: {activeQueueEntry.status}
                </span>
                <span className="text-xs text-slate-400 font-medium">Checked in at {new Date(activeQueueEntry.checkedInAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
              </div>

              <div className="flex items-baseline gap-4 mt-2">
                <div className="text-4xl sm:text-5xl font-black text-[#125B50] tracking-tight">
                  {activeQueueEntry.tokenNumber}
                </div>
                <div>
                  <div className="text-sm font-extrabold text-slate-900">{activeQueueEntry.doctorName}</div>
                  <div className="text-xs font-semibold text-[#125B50]">{activeQueueEntry.departmentName} · {activeQueueEntry.roomNumber} (Floor {activeQueueEntry.floor})</div>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 bg-slate-50 p-4 rounded-2xl border border-slate-100">
              <div className="text-center p-2 rounded-xl bg-white border border-slate-100">
                <div className="text-[10px] text-slate-400 font-bold uppercase">People Ahead</div>
                <div className="text-xl font-black text-slate-900 mt-0.5">{activeQueueEntry.peopleAhead ?? 0}</div>
              </div>

              <div className="text-center p-2 rounded-xl bg-white border border-slate-100">
                <div className="text-[10px] text-slate-400 font-bold uppercase">Est. Wait</div>
                <div className="text-xl font-black text-amber-600 mt-0.5">~{activeQueueEntry.estimatedWaitMinutes ?? 10}m</div>
              </div>

              <div className="text-center p-2 rounded-xl bg-white border border-slate-100 col-span-2 sm:col-span-1">
                <div className="text-[10px] text-slate-400 font-bold uppercase">Now Serving</div>
                <div className="text-xl font-black text-emerald-600 mt-0.5">{activeQueueEntry.tokenNumber.split('-')[0]}-...</div>
              </div>
            </div>
          </div>

          <div className="mt-5 pt-4 border-t border-slate-100 flex items-center justify-between gap-3 flex-wrap">
            <div className="text-xs text-slate-500 font-medium flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-[#125B50]" />
              <span>Realtime synchronization active · Automatic voice & visual notifications enabled</span>
            </div>

            <button
              onClick={() => navigate('/navigation', { state: { targetRoom: activeQueueEntry.roomNumber, targetDepartment: activeQueueEntry.departmentName } })}
              className="btn-primary py-2 px-4 text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-xs"
            >
              <Navigation className="w-3.5 h-3.5" />
              <span>Navigate to Room {activeQueueEntry.roomNumber}</span>
            </button>
          </div>
        </motion.div>
      )}

      {/* 3. Appointments List */}
      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map(i => (
            <div key={i} className="card bg-white animate-pulse h-36 rounded-2xl" />
          ))}
        </div>
      ) : appointments.length === 0 ? (
        <div className="card bg-white text-center py-12 rounded-2xl space-y-3 border border-slate-200">
          <Calendar className="w-12 h-12 text-[#125B50] mx-auto opacity-40" />
          <h3 className="text-base font-bold text-slate-900">
            {isDoctor ? 'No Scheduled Patient Consultations' : t('appointments.no_appointments', 'No Scheduled Appointments')}
          </h3>
          <p className="text-xs text-slate-500 max-w-sm mx-auto">
            {isDoctor
              ? 'You currently have no patient consultations scheduled for today or upcoming clinics.'
              : t('appointments.no_appointments_desc', 'You currently have no active hospital appointments. Click below to book a consultation with any specialist doctor.')}
          </p>
          {isDoctor ? (
            <button
              onClick={() => navigate('/doctor')}
              className="btn-primary text-xs font-bold py-2 px-4 mt-2 cursor-pointer"
            >
              Open Doctor Queue
            </button>
          ) : (
            <button
              onClick={handleOpenBooking}
              className="btn-primary text-xs font-bold py-2 px-4 mt-2 cursor-pointer"
            >
              {t('appointments.book_btn', 'Book Appointment')}
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex items-center justify-between text-xs font-bold text-[#125B50] px-1">
            <span>
              {isDoctor
                ? `SCHEDULED PATIENT CONSULTATIONS (${appointments.length})`
                : `${t('appointments.tab_all', 'SCHEDULED APPOINTMENTS').toUpperCase()} (${appointments.length})`}
            </span>
            <span className="text-[11px] text-slate-500 font-normal">Real-time hospital queue sync</span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {appointments.map((apt, i) => (
              <AppointmentCard
                key={apt.id}
                apt={apt}
                index={i}
                onCancel={handleCancelAppointment}
                onCheckIn={handleCheckIn}
                onUpdateStatus={handleUpdateStatus}
                activeQueueEntry={activeQueueEntry}
                checkingIn={checkingInId === apt.id}
                isDoctor={isDoctor}
              />
            ))}
          </div>
        </div>
      )}

      {/* 3. Appointment Helpdesk Card */}
      <div className="card bg-white p-5 rounded-2xl border border-slate-200 space-y-2">
        <div className="text-sm font-bold text-slate-900 flex items-center gap-2">
          <Phone className="w-4 h-4 text-[#125B50]" />
          <span>{t('header.hospital_name', 'NovaCare Hospital')} · OPD Helpdesk</span>
        </div>
        <div className="text-xs text-slate-600 space-y-1">
          <div>
            Central Scheduling Desk: <strong className="text-slate-900">+91 98765 43200</strong>
          </div>
          <div className="text-[11px] text-slate-400 font-medium">
            Timings: Monday – Saturday, 8:00 AM – 8:00 PM · Emergency trauma admissions are available 24/7.
          </div>
        </div>
      </div>

      {/* ─────────────────────────────────────────────────────────────────────────
          4. BOOK NEW APPOINTMENT MODAL (Patient Outpatient Consultation)
         ───────────────────────────────────────────────────────────────────────── */}
      <AnimatePresence>
        {!isDoctor && isBookingOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-xs overflow-y-auto">
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 12 }}
              className="w-full max-w-2xl bg-white rounded-2xl sm:rounded-3xl shadow-2xl overflow-hidden my-auto max-h-[92vh] flex flex-col border border-slate-100"
            >
              {/* Modal Header */}
              <div className="flex items-center justify-between px-5 sm:px-6 py-4 border-b border-slate-100 bg-[#125B50] text-white shrink-0">
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-xl bg-white/20 flex items-center justify-center text-white shadow-xs">
                    <Calendar className="w-4 h-4" />
                  </div>
                  <div>
                    <h2 className="text-sm sm:text-base font-extrabold text-white">{t('appointments.modal_title', 'Book Outpatient Consultation')}</h2>
                    <p className="text-[11px] text-teal-100">{t('header.hospital_name', 'NovaCare Hospital')}</p>
                  </div>
                </div>
                <button
                  onClick={() => setIsBookingOpen(false)}
                  className="p-1.5 text-teal-100 hover:text-white rounded-lg hover:bg-white/10 transition-colors cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Confirmation Screen View */}
              {confirmedAppointment ? (
                <div className="p-5 sm:p-8 text-center space-y-5 overflow-y-auto flex-1">
                  <div className="w-14 h-14 bg-emerald-100 text-emerald-700 rounded-full flex items-center justify-center mx-auto shadow-xs">
                    <CheckCircle2 className="w-8 h-8" />
                  </div>

                  <div>
                    <span className="text-xs font-bold uppercase text-emerald-700 tracking-wider">{t('appointments.booking_success', 'Booking Successful').replace('#{token}', `#${confirmedAppointment.tokenNumber}`)}</span>
                    <h3 className="text-xl font-extrabold text-slate-900 mt-1">{t('appointments.status_confirmed', 'Appointment Confirmed!')}</h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Your consultation slot has been reserved in the hospital queue.
                    </p>
                  </div>

                  <div className="bg-slate-50 border border-slate-200 rounded-2xl p-5 text-left space-y-2 text-xs font-medium text-slate-800">
                    <div className="flex justify-between border-b border-slate-200 pb-2">
                      <span className="text-slate-500">Appointment ID:</span>
                      <span className="font-bold text-[#125B50] font-mono">{confirmedAppointment.id}</span>
                    </div>
                    <div className="flex justify-between border-b border-slate-200 pb-2">
                      <span className="text-slate-500">{t('appointments.fullname', 'Patient Name')}:</span>
                      <span className="font-bold">{confirmedAppointment.patientName}</span>
                    </div>
                    <div className="flex justify-between border-b border-slate-200 pb-2">
                      <span className="text-slate-500">{t('common.doctor', 'Doctor')}:</span>
                      <span className="font-bold">{confirmedAppointment.doctorName}</span>
                    </div>
                    <div className="flex justify-between border-b border-slate-200 pb-2">
                      <span className="text-slate-500">{t('common.department', 'Department')}:</span>
                      <span className="font-bold">{confirmedAppointment.departmentName}</span>
                    </div>
                    <div className="flex justify-between border-b border-slate-200 pb-2">
                      <span className="text-slate-500">{t('common.date', 'Date')} & {t('common.time', 'Time')}:</span>
                      <span className="font-bold text-[#125B50]">{confirmedAppointment.displayDate || confirmedAppointment.date} at {confirmedAppointment.timeSlot || confirmedAppointment.time}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">{t('appointments.room', 'Room')} & {t('appointments.token', 'Token #')}:</span>
                      <span className="font-bold">{confirmedAppointment.room} · Floor {confirmedAppointment.floor} (Token #{confirmedAppointment.tokenNumber})</span>
                    </div>
                  </div>

                  <div className="flex justify-center gap-3 pt-2">
                    <button
                      onClick={() => setIsBookingOpen(false)}
                      className="btn-primary text-xs py-2.5 px-6 font-bold shadow-xs cursor-pointer"
                    >
                      {t('appointments.tab_all', 'View My Appointments')}
                    </button>
                  </div>
                </div>
              ) : (
                /* Booking Form */
                <form onSubmit={handleBookSubmit} className="p-4 sm:p-6 space-y-4 text-xs overflow-y-auto flex-1">
                  {/* Row 1: Patient Name & Phone */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <label className="block text-slate-800 font-bold mb-1">
                        {t('appointments.fullname', 'Full Name')} <span className="text-rose-500">*</span>
                      </label>
                      <input
                        type="text"
                        value={fullName}
                        onChange={e => setFullName(e.target.value)}
                        placeholder="e.g. Rahul Sharma"
                        required
                        className="input-base text-xs"
                      />
                    </div>

                    <div>
                      <label className="block text-slate-800 font-bold mb-1">
                        {t('appointments.phone', 'Mobile Number')} (10 Digits) <span className="text-rose-500">*</span>
                      </label>
                      <input
                        type="tel"
                        value={phone}
                        onChange={e => setPhone(e.target.value)}
                        placeholder="e.g. 9876543210"
                        required
                        maxLength={13}
                        className="input-base text-xs"
                      />
                    </div>
                  </div>

                  {/* Row 2: Email & Department */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <label className="block text-slate-800 font-bold mb-1">
                        {t('appointments.email', 'Email Address')} <span className="text-rose-500">*</span>
                      </label>
                      <input
                        type="email"
                        value={email}
                        onChange={e => setEmail(e.target.value)}
                        placeholder="e.g. patient@example.com"
                        required
                        className="input-base text-xs"
                      />
                    </div>

                    <div>
                      <label className="block text-slate-800 font-bold mb-1">
                        {t('appointments.select_dept', 'Department')} <span className="text-rose-500">*</span>
                      </label>
                      <select
                        value={selectedDeptId}
                        onChange={e => setSelectedDeptId(e.target.value)}
                        className="input-base text-xs"
                        required
                      >
                        {departments.map(dept => (
                          <option key={dept.id} value={dept.id}>
                            {dept.name} (Floor {dept.floor === 0 ? 'G' : dept.floor})
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {/* Row 3: Doctor & Date */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <label className="block text-slate-800 font-bold mb-1">
                        {t('appointments.select_doctor', 'Attending Doctor')} <span className="text-rose-500">*</span>
                      </label>
                      <select
                        value={selectedDoctorId}
                        onChange={e => setSelectedDoctorId(e.target.value)}
                        className="input-base text-xs"
                        required
                      >
                        {filteredDoctors.length > 0 ? (
                          filteredDoctors.map(doc => (
                            <option key={doc.id} value={doc.id}>
                              {doc.name} — {doc.specialization} (₹{doc.consultationFee})
                            </option>
                          ))
                        ) : (
                          <option value="" disabled>
                            No doctors found for this department
                          </option>
                        )}
                      </select>
                    </div>

                    <div>
                      <label className="block text-slate-800 font-bold mb-1">
                        {t('appointments.select_date', 'Preferred Date')} <span className="text-rose-500">*</span>
                      </label>
                      <input
                        type="date"
                        min={todayMinDate}
                        value={selectedDate}
                        onChange={e => setSelectedDate(e.target.value)}
                        required
                        className="input-base text-xs"
                      />
                    </div>
                  </div>

                  {/* Row 4: Problem / Symptoms */}
                  <div>
                    <label className="block text-slate-800 font-bold mb-1">
                      {t('appointments.reason_label', 'Problem / Symptoms')} <span className="text-rose-500">*</span>
                    </label>
                    <textarea
                      rows={2}
                      value={problem}
                      onChange={e => setProblem(e.target.value)}
                      placeholder={t('appointments.reason_placeholder', 'Describe your symptoms or reason for visit...')}
                      required
                      className="input-base text-xs resize-none"
                    />
                  </div>

                  {/* Row 5: Time Slot Selection */}
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="text-slate-800 font-bold">
                        {t('appointments.select_time', 'Select Available Time Slot')} <span className="text-rose-500">*</span>
                      </label>
                      {loadingSlots ? (
                        <span className="text-[10px] text-[#125B50] flex items-center gap-1 font-semibold">
                          <Loader2 className="w-3 h-3 animate-spin" /> Checking availability...
                        </span>
                      ) : (
                        <span className="text-[10px] text-emerald-700 font-bold">
                          ✓ {availableSlots.filter(s => s.available).length} slots open
                        </span>
                      )}
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-7 gap-1.5 sm:gap-2">
                      {availableSlots.map(({ slot, available, isBooked }) => {
                        const isSelected = selectedTimeSlot === slot;
                        return (
                          <button
                            key={slot}
                            type="button"
                            disabled={!available}
                            onClick={() => setSelectedTimeSlot(slot)}
                            className={`p-2 sm:p-2.5 rounded-xl text-center text-[11px] sm:text-xs font-bold transition-all border cursor-pointer ${isBooked
                                ? 'bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed opacity-50 line-through'
                                : isSelected
                                  ? 'bg-[#125B50] text-white border-[#125B50] shadow-sm'
                                  : 'bg-white text-slate-800 border-slate-200 hover:border-[#125B50]'
                              }`}
                          >
                            <div>{slot}</div>
                            <div className="text-[9px] font-medium mt-0.5">
                              {isBooked ? 'Booked' : isSelected ? 'Selected' : 'Available'}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Modal Footer Actions */}
                  <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={() => setIsBookingOpen(false)}
                      className="btn-secondary text-xs py-2 px-4 font-bold cursor-pointer"
                    >
                      {t('btn.cancel', 'Cancel')}
                    </button>

                    <button
                      type="submit"
                      disabled={submitting || !selectedTimeSlot}
                      className="btn-primary text-xs py-2.5 px-6 font-bold flex items-center gap-2 disabled:opacity-40 cursor-pointer"
                    >
                      {submitting ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          <span>{t('appointments.booking_in_progress', 'Reserving Slot...')}</span>
                        </>
                      ) : (
                        <>
                          <ShieldCheck className="w-4 h-4" />
                          <span>{t('appointments.confirm_booking', 'Confirm & Book')}</span>
                        </>
                      )}
                    </button>
                  </div>
                </form>
              )}
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
