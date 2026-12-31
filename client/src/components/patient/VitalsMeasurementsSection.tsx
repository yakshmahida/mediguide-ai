import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Activity, Heart, Thermometer, Wind, Scale, Ruler,
  TrendingUp, Calendar, UserCheck, AlertCircle, ShieldAlert,
  Plus, Edit3, X, Check, Clock, ChevronDown, ChevronUp,
  Info, ShieldCheck, Sparkles, CheckCircle2
} from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuthStore } from '../../store/authStore';
import { useLanguageStore } from '../../store/languageStore';
import { recordPatientVitals } from '../../lib/api';
import type { VitalsRecord, PatientDetail } from '../../types';

interface VitalsMeasurementsSectionProps {
  patient: PatientDetail;
  onVitalsUpdated?: (newVitals: VitalsRecord) => void;
  canEdit?: boolean;
}

export function calculateLiveBMI(height_cm: number, weight_kg: number): number {
  if (!height_cm || height_cm <= 0 || !weight_kg || weight_kg <= 0) return 0;
  const height_m = height_cm / 100;
  return Math.round((weight_kg / (height_m * height_m)) * 10) / 10;
}

export function getBMICategoryClient(bmi: number, age: number = 30): { labelKey: string; defaultLabel: string; color: string; bg: string; border: string; isPediatric: boolean } {
  if (!bmi || bmi <= 0) {
    return { labelKey: 'vitals.cat_unknown', defaultLabel: 'Not Recorded', color: 'text-slate-500', bg: 'bg-slate-100', border: 'border-slate-200', isPediatric: false };
  }

  if (age < 18) {
    return {
      labelKey: 'vitals.cat_pediatric',
      defaultLabel: 'Pediatric (Age-specific BMI interpretation required)',
      color: 'text-purple-700',
      bg: 'bg-purple-50',
      border: 'border-purple-200',
      isPediatric: true
    };
  }

  if (bmi < 18.5) {
    return { labelKey: 'vitals.cat_underweight', defaultLabel: 'Underweight', color: 'text-blue-700', bg: 'bg-blue-50', border: 'border-blue-200', isPediatric: false };
  } else if (bmi <= 24.9) {
    return { labelKey: 'vitals.cat_normal', defaultLabel: 'Normal', color: 'text-emerald-700', bg: 'bg-emerald-50', border: 'border-emerald-200', isPediatric: false };
  } else if (bmi <= 29.9) {
    return { labelKey: 'vitals.cat_overweight', defaultLabel: 'Overweight', color: 'text-amber-700', bg: 'bg-amber-50', border: 'border-amber-200', isPediatric: false };
  } else {
    return { labelKey: 'vitals.cat_obesity', defaultLabel: 'Obesity', color: 'text-rose-700', bg: 'bg-rose-50', border: 'border-rose-200', isPediatric: false };
  }
}

export default function VitalsMeasurementsSection({
  patient,
  onVitalsUpdated,
  canEdit = false
}: VitalsMeasurementsSectionProps) {
  const { user } = useAuthStore();
  const { t } = useLanguageStore();

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showAllHistory, setShowAllHistory] = useState(false);

  // Form State
  const [heightCm, setHeightCm] = useState<string>(patient.vitals?.height_cm ? String(patient.vitals.height_cm) : '175');
  const [weightKg, setWeightKg] = useState<string>(patient.vitals?.weight_kg ? String(patient.vitals.weight_kg) : '72');
  const [systolic, setSystolic] = useState<string>(patient.vitals?.blood_pressure_systolic ? String(patient.vitals.blood_pressure_systolic) : '120');
  const [diastolic, setDiastolic] = useState<string>(patient.vitals?.blood_pressure_diastolic ? String(patient.vitals.blood_pressure_diastolic) : '80');
  const [heartRate, setHeartRate] = useState<string>(patient.vitals?.heart_rate ? String(patient.vitals.heart_rate) : '74');
  const [temperature, setTemperature] = useState<string>(patient.vitals?.temperature ? String(patient.vitals.temperature) : '98.4');
  const [spo2, setSpo2] = useState<string>(patient.vitals?.spo2 ? String(patient.vitals.spo2) : '98');
  const [notes, setNotes] = useState<string>('');
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});

  const latestVitals = patient.vitals || (patient.vitalsHistory && patient.vitalsHistory[0]) || null;
  const historyList = patient.vitalsHistory || (patient.vitals ? [patient.vitals] : []);
  const patientAge = patient.age || 30;

  // Live BMI Preview in Modal
  const liveHeight = parseFloat(heightCm);
  const liveWeight = parseFloat(weightKg);
  const previewBmi = calculateLiveBMI(liveHeight, liveWeight);
  const previewCategory = getBMICategoryClient(previewBmi, patientAge);

  const activeCategory = latestVitals
    ? getBMICategoryClient(latestVitals.bmi, patientAge)
    : getBMICategoryClient(0, patientAge);

  // Validate form before submitting
  const validateForm = () => {
    const errors: Record<string, string> = {};

    if (!heightCm || isNaN(liveHeight)) {
      errors.heightCm = t('vitals.err_height_req', 'Height is required.');
    } else if (liveHeight <= 0) {
      errors.heightCm = t('vitals.err_height_positive', 'Height must be a positive number greater than 0.');
    } else if (liveHeight < 30 || liveHeight > 300) {
      errors.heightCm = t('vitals.err_height_bounds', 'Height must be between 30 and 300 cm.');
    }

    if (!weightKg || isNaN(liveWeight)) {
      errors.weightKg = t('vitals.err_weight_req', 'Weight is required.');
    } else if (liveWeight <= 0) {
      errors.weightKg = t('vitals.err_weight_positive', 'Weight must be a positive number greater than 0.');
    } else if (liveWeight < 1 || liveWeight > 500) {
      errors.weightKg = t('vitals.err_weight_bounds', 'Weight must be between 1 and 500 kg.');
    }

    const sysNum = parseInt(systolic, 10);
    if (systolic && (isNaN(sysNum) || sysNum < 50 || sysNum > 260)) {
      errors.systolic = t('vitals.err_systolic', 'Systolic BP must be between 50 and 260 mmHg.');
    }

    const diaNum = parseInt(diastolic, 10);
    if (diastolic && (isNaN(diaNum) || diaNum < 30 || diaNum > 160)) {
      errors.diastolic = t('vitals.err_diastolic', 'Diastolic BP must be between 30 and 160 mmHg.');
    }

    const hrNum = parseInt(heartRate, 10);
    if (heartRate && (isNaN(hrNum) || hrNum < 30 || hrNum > 250)) {
      errors.heartRate = t('vitals.err_hr', 'Heart rate must be between 30 and 250 bpm.');
    }

    const tempNum = parseFloat(temperature);
    if (temperature && (isNaN(tempNum) || tempNum < 90 || tempNum > 110)) {
      errors.temperature = t('vitals.err_temp', 'Temperature must be between 90.0 and 110.0 °F.');
    }

    const spo2Num = parseInt(spo2, 10);
    if (spo2 && (isNaN(spo2Num) || spo2Num < 50 || spo2Num > 100)) {
      errors.spo2 = t('vitals.err_spo2', 'SpO₂ percentage must be between 50% and 100%.');
    }

    setFormErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleSaveVitals = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateForm()) return;

    setIsSubmitting(true);
    try {
      const res = await recordPatientVitals(patient.patientId || patient.id, {
        height_cm: parseFloat(heightCm),
        weight_kg: parseFloat(weightKg),
        blood_pressure_systolic: systolic ? parseInt(systolic, 10) : undefined,
        blood_pressure_diastolic: diastolic ? parseInt(diastolic, 10) : undefined,
        heart_rate: heartRate ? parseInt(heartRate, 10) : undefined,
        temperature: temperature ? parseFloat(temperature) : undefined,
        spo2: spo2 ? parseInt(spo2, 10) : undefined,
        notes: notes.trim() || undefined
      });

      if (res.success) {
        toast.success(res.message || 'Vitals recorded successfully.');
        setIsModalOpen(false);
        if (onVitalsUpdated) {
          onVitalsUpdated(res.vitals);
        }
      }
    } catch (err: any) {
      const errorMsg = err.response?.data?.error || t('vitals.save_failed', 'Failed to save vitals record.');
      toast.error(errorMsg);
    } finally {
      setIsSubmitting(false);
    }
  };

  const formattedDate = latestVitals?.recorded_at
    ? new Date(latestVitals.recorded_at).toLocaleDateString(undefined, {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
      })
    : null;

  return (
    <div className="space-y-6">
      {/* Top Clinical Card: Vitals & Measurements Overview */}
      <div className="bg-white rounded-3xl border border-slate-200 shadow-sm p-5 sm:p-6 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 pb-4">
          <div>
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-xl bg-[#125B50]/10 text-[#125B50] flex items-center justify-center">
                <Activity className="w-4 h-4" />
              </div>
              <h3 className="text-base sm:text-lg font-black text-slate-900">
                {t('vitals.section_title', 'Vitals & Measurements')}
              </h3>
            </div>
            <p className="text-xs text-slate-500 font-medium mt-0.5">
              {t('vitals.section_desc', 'Authoritative clinical physiological measurements and calculated BMI.')}
            </p>
          </div>

          {canEdit && (
            <button
              onClick={() => {
                setFormErrors({});
                setIsModalOpen(true);
              }}
              className="px-4 py-2 bg-[#125B50] hover:bg-[#0E483F] text-white text-xs font-bold rounded-xl shadow-xs flex items-center gap-2 transition-all cursor-pointer self-start sm:self-auto"
            >
              <Edit3 className="w-3.5 h-3.5" />
              <span>{t('vitals.update_btn', 'Update Vitals')}</span>
            </button>
          )}
        </div>

        {/* Primary Vitals Grid (Height, Weight, BMI, Blood Pressure, Heart Rate, SpO2, Temperature) */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
          {/* Height Card */}
          <div className="p-4 rounded-2xl bg-slate-50 border border-slate-100 flex flex-col justify-between">
            <div className="flex items-center justify-between text-slate-400">
              <span className="text-[11px] font-bold uppercase tracking-wider">{t('vitals.height', 'Height')}</span>
              <Ruler className="w-4 h-4 text-slate-400" />
            </div>
            <div className="mt-3">
              <div className="text-xl sm:text-2xl font-black text-slate-900">
                {latestVitals ? `${latestVitals.height_cm}` : '—'}
                <span className="text-xs font-bold text-slate-500 ml-1">cm</span>
              </div>
              <div className="text-[10px] text-slate-400 font-semibold mt-0.5">
                {latestVitals ? `${(latestVitals.height_cm / 100).toFixed(2)} m` : t('vitals.unrecorded', 'Unrecorded')}
              </div>
            </div>
          </div>

          {/* Weight Card */}
          <div className="p-4 rounded-2xl bg-slate-50 border border-slate-100 flex flex-col justify-between">
            <div className="flex items-center justify-between text-slate-400">
              <span className="text-[11px] font-bold uppercase tracking-wider">{t('vitals.weight', 'Weight')}</span>
              <Scale className="w-4 h-4 text-slate-400" />
            </div>
            <div className="mt-3">
              <div className="text-xl sm:text-2xl font-black text-slate-900">
                {latestVitals ? `${latestVitals.weight_kg}` : '—'}
                <span className="text-xs font-bold text-slate-500 ml-1">kg</span>
              </div>
              <div className="text-[10px] text-slate-400 font-semibold mt-0.5">
                {latestVitals ? `${(latestVitals.weight_kg * 2.20462).toFixed(1)} lbs` : t('vitals.unrecorded', 'Unrecorded')}
              </div>
            </div>
          </div>

          {/* Calculated BMI Card */}
          <div className="p-4 rounded-2xl bg-teal-50/70 border border-teal-100 flex flex-col justify-between">
            <div className="flex items-center justify-between text-[#125B50]">
              <span className="text-[11px] font-bold uppercase tracking-wider">{t('vitals.bmi', 'BMI')}</span>
              <Sparkles className="w-4 h-4 text-[#125B50]" />
            </div>
            <div className="mt-3">
              <div className="text-xl sm:text-2xl font-black text-[#125B50]">
                {latestVitals ? `${latestVitals.bmi}` : '—'}
                <span className="text-xs font-bold text-teal-700 ml-1">kg/m²</span>
              </div>
              <div className="mt-1">
                <span className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-extrabold border ${activeCategory.bg} ${activeCategory.color} ${activeCategory.border}`}>
                  {t(activeCategory.labelKey, activeCategory.defaultLabel)}
                </span>
              </div>
            </div>
          </div>

          {/* Blood Pressure Card */}
          <div className="p-4 rounded-2xl bg-slate-50 border border-slate-100 flex flex-col justify-between">
            <div className="flex items-center justify-between text-slate-400">
              <span className="text-[11px] font-bold uppercase tracking-wider">{t('vitals.bp', 'Blood Pressure')}</span>
              <Activity className="w-4 h-4 text-rose-500" />
            </div>
            <div className="mt-3">
              <div className="text-xl sm:text-2xl font-black text-slate-900">
                {latestVitals && latestVitals.blood_pressure_systolic
                  ? `${latestVitals.blood_pressure_systolic}/${latestVitals.blood_pressure_diastolic}`
                  : '—'}
                <span className="text-xs font-bold text-slate-500 ml-1">mmHg</span>
              </div>
              <div className="text-[10px] text-slate-400 font-semibold mt-0.5">
                {latestVitals ? t('vitals.resting_bp', 'Resting Brachial') : t('vitals.unrecorded', 'Unrecorded')}
              </div>
            </div>
          </div>

          {/* Heart Rate Card */}
          <div className="p-4 rounded-2xl bg-slate-50 border border-slate-100 flex flex-col justify-between">
            <div className="flex items-center justify-between text-slate-400">
              <span className="text-[11px] font-bold uppercase tracking-wider">{t('vitals.heart_rate', 'Heart Rate')}</span>
              <Heart className="w-4 h-4 text-rose-500" />
            </div>
            <div className="mt-3">
              <div className="text-xl sm:text-2xl font-black text-slate-900">
                {latestVitals?.heart_rate ? `${latestVitals.heart_rate}` : '—'}
                <span className="text-xs font-bold text-slate-500 ml-1">bpm</span>
              </div>
              <div className="text-[10px] text-emerald-600 font-bold mt-0.5">
                {latestVitals?.heart_rate ? t('vitals.rhythm_normal', 'Normal Sinus Rhythm') : ''}
              </div>
            </div>
          </div>

          {/* Temperature Card */}
          <div className="p-4 rounded-2xl bg-slate-50 border border-slate-100 flex flex-col justify-between">
            <div className="flex items-center justify-between text-slate-400">
              <span className="text-[11px] font-bold uppercase tracking-wider">{t('vitals.temperature', 'Temperature')}</span>
              <Thermometer className="w-4 h-4 text-amber-500" />
            </div>
            <div className="mt-3">
              <div className="text-xl sm:text-2xl font-black text-slate-900">
                {latestVitals?.temperature ? `${latestVitals.temperature}` : '—'}
                <span className="text-xs font-bold text-slate-500 ml-1">°F</span>
              </div>
              <div className="text-[10px] text-slate-400 font-semibold mt-0.5">
                {latestVitals?.temperature
                  ? `${(((latestVitals.temperature - 32) * 5) / 9).toFixed(1)} °C`
                  : t('vitals.oral_tympanic', 'Oral / Tympanic')}
              </div>
            </div>
          </div>

          {/* SpO2 Card */}
          <div className="p-4 rounded-2xl bg-slate-50 border border-slate-100 flex flex-col justify-between">
            <div className="flex items-center justify-between text-slate-400">
              <span className="text-[11px] font-bold uppercase tracking-wider">{t('vitals.spo2', 'SpO₂')}</span>
              <Wind className="w-4 h-4 text-blue-500" />
            </div>
            <div className="mt-3">
              <div className="text-xl sm:text-2xl font-black text-slate-900">
                {latestVitals?.spo2 ? `${latestVitals.spo2}` : '—'}
                <span className="text-xs font-bold text-slate-500 ml-1">%</span>
              </div>
              <div className="text-[10px] text-emerald-600 font-bold mt-0.5">
                {latestVitals?.spo2 && latestVitals.spo2 >= 95 ? t('vitals.o2_sat_optimal', 'Oxygen Saturation Normal') : ''}
              </div>
            </div>
          </div>

          {/* Last Updated Meta Card */}
          <div className="p-4 rounded-2xl bg-slate-50 border border-slate-100 flex flex-col justify-between">
            <div className="flex items-center justify-between text-slate-400">
              <span className="text-[11px] font-bold uppercase tracking-wider">{t('vitals.last_updated', 'Last Updated')}</span>
              <Clock className="w-4 h-4 text-slate-400" />
            </div>
            <div className="mt-3">
              <div className="text-xs font-extrabold text-slate-800">
                {formattedDate || t('vitals.not_recorded_yet', 'Not recorded yet')}
              </div>
              <div className="text-[10px] text-slate-500 font-medium truncate mt-0.5">
                {t('vitals.recorded_by', 'By:')} {latestVitals?.recorded_by_name || 'NovaCare Staff'}
              </div>
            </div>
          </div>
        </div>

        {/* Informational Safety Note */}
        <div className="flex items-start gap-2.5 p-3.5 rounded-2xl bg-blue-50/60 border border-blue-100 text-blue-900 text-xs">
          <Info className="w-4 h-4 text-blue-600 flex-shrink-0 mt-0.5" />
          <div className="space-y-0.5 leading-relaxed">
            <p className="font-bold">
              {t('vitals.clinical_disclaimer_title', 'Clinical Screening Note')}
            </p>
            <p className="text-[11px] text-blue-800">
              {t('vitals.clinical_disclaimer', 'BMI is a screening measure and should be interpreted by a qualified healthcare professional.')}
              {patientAge < 18 && (
                <span className="font-semibold block text-purple-800 mt-1">
                  ⚠️ {t('vitals.pediatric_notice', 'For children and adolescents under 18 years, age-and-sex-specific pediatric growth percentiles are required.')}
                </span>
              )}
            </p>
          </div>
        </div>
      </div>

      {/* Historical Trend & Timeline Chart */}
      {historyList.length >= 2 && (
        <div className="bg-white rounded-3xl border border-slate-200 shadow-sm p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div>
              <h4 className="text-sm font-black text-slate-900 flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-[#125B50]" />
                <span>{t('vitals.bmi_trend_title', 'BMI Trend & Longitudinal History')}</span>
              </h4>
              <p className="text-[11px] text-slate-400 font-medium">
                {t('vitals.bmi_trend_desc', 'Track changes in Body Mass Index over time.')}
              </p>
            </div>
            <span className="text-xs font-bold text-slate-500">
              {historyList.length} {t('vitals.records_count', 'Measurements')}
            </span>
          </div>

          {/* Simple Visual SVG Trend Chart */}
          <div className="p-4 rounded-2xl bg-slate-50/80 border border-slate-100">
            <div className="flex items-end justify-between gap-2 h-36 pt-4 pb-2 px-2">
              {[...historyList].reverse().map((record, idx) => {
                const dateStr = new Date(record.recorded_at).toLocaleDateString(undefined, {
                  day: '2-digit',
                  month: 'short'
                });
                // Height calculation relative to 15-35 range
                const normalizedHeight = Math.min(100, Math.max(20, ((record.bmi - 15) / 20) * 100));

                return (
                  <div key={record.id || idx} className="flex-1 flex flex-col items-center gap-1.5 h-full justify-end group">
                    <span className="text-[10px] font-black text-[#125B50] group-hover:scale-110 transition-transform">
                      {record.bmi}
                    </span>
                    <div className="w-full max-w-[36px] bg-slate-200 rounded-t-xl overflow-hidden flex items-end h-24">
                      <div
                        style={{ height: `${normalizedHeight}%` }}
                        className="w-full bg-[#125B50] hover:bg-[#0E483F] transition-all rounded-t-xl shadow-xs"
                      />
                    </div>
                    <span className="text-[10px] font-bold text-slate-500 truncate max-w-[50px]">
                      {dateStr}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Historical Records Table */}
      {historyList.length > 0 && (
        <div className="bg-white rounded-3xl border border-slate-200 shadow-sm p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <h4 className="text-sm font-black text-slate-900 flex items-center gap-2">
              <Calendar className="w-4 h-4 text-slate-600" />
              <span>{t('vitals.history_table_title', 'Clinical Vitals Record Log')}</span>
            </h4>
            {historyList.length > 2 && (
              <button
                onClick={() => setShowAllHistory(!showAllHistory)}
                className="text-xs font-bold text-[#125B50] hover:underline flex items-center gap-1 cursor-pointer"
              >
                <span>{showAllHistory ? t('vitals.show_less', 'Show Less') : t('vitals.show_all', 'Show All')}</span>
                {showAllHistory ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
              </button>
            )}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead>
                <tr className="text-slate-400 font-bold border-b border-slate-100">
                  <th className="pb-2.5">{t('vitals.th_date', 'Recorded Date')}</th>
                  <th className="pb-2.5">{t('vitals.th_height', 'Height')}</th>
                  <th className="pb-2.5">{t('vitals.th_weight', 'Weight')}</th>
                  <th className="pb-2.5">{t('vitals.th_bmi', 'BMI & Category')}</th>
                  <th className="pb-2.5">{t('vitals.th_bp', 'BP (mmHg)')}</th>
                  <th className="pb-2.5">{t('vitals.th_hr', 'Pulse / SpO₂')}</th>
                  <th className="pb-2.5 text-right">{t('vitals.th_recorded_by', 'Clinician')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-medium text-slate-700">
                {(showAllHistory ? historyList : historyList.slice(0, 3)).map((rec, idx) => {
                  const cat = getBMICategoryClient(rec.bmi, patientAge);
                  const dateStr = new Date(rec.recorded_at).toLocaleDateString(undefined, {
                    day: '2-digit',
                    month: 'short',
                    year: 'numeric'
                  });

                  return (
                    <tr key={rec.id || idx} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-2.5 font-bold text-slate-900">{dateStr}</td>
                      <td className="py-2.5">{rec.height_cm} cm</td>
                      <td className="py-2.5">{rec.weight_kg} kg</td>
                      <td className="py-2.5">
                        <span className="font-extrabold text-slate-900 mr-2">{rec.bmi}</span>
                        <span className={`px-2 py-0.5 rounded text-[9px] font-extrabold ${cat.bg} ${cat.color}`}>
                          {t(cat.labelKey, cat.defaultLabel)}
                        </span>
                      </td>
                      <td className="py-2.5 font-semibold">
                        {rec.blood_pressure_systolic ? `${rec.blood_pressure_systolic}/${rec.blood_pressure_diastolic}` : '—'}
                      </td>
                      <td className="py-2.5">
                        {rec.heart_rate ? `${rec.heart_rate} bpm` : '—'} · {rec.spo2 ? `${rec.spo2}%` : '—'}
                      </td>
                      <td className="py-2.5 text-right text-slate-500 font-semibold">
                        {rec.recorded_by_name || 'Staff'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────────────────
          UPDATE VITALS MODAL (Authorized Doctors & Medical Staff)
         ───────────────────────────────────────────────────────────────────────── */}
      <AnimatePresence>
        {isModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 16 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 16 }}
              className="w-full max-w-lg bg-white rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
            >
              {/* Modal Header */}
              <div className="px-6 py-4 bg-[#10564C] text-white flex items-center justify-between flex-shrink-0">
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-xl bg-white/20 flex items-center justify-center">
                    <Activity className="w-4 h-4 text-white" />
                  </div>
                  <div>
                    <h3 className="font-extrabold text-sm text-white">
                      {t('vitals.modal_title', 'Update Patient Clinical Vitals')}
                    </h3>
                    <p className="text-[11px] text-teal-100">
                      {patient.name} ({patient.patientId}) · {patientAge} {t('vitals.years_old', 'years old')}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="p-1.5 rounded-lg text-teal-100 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Modal Form */}
              <form onSubmit={handleSaveVitals} className="p-6 space-y-4 overflow-y-auto text-xs">
                {/* Live Calculated BMI Preview Banner */}
                <div className="p-3.5 rounded-2xl bg-teal-50 border border-teal-200 flex items-center justify-between">
                  <div>
                    <div className="text-[10px] font-bold text-teal-800 uppercase tracking-wider">
                      {t('vitals.auto_calculated_bmi', 'Calculated Body Mass Index (BMI)')}
                    </div>
                    <div className="text-xl font-black text-[#125B50] mt-0.5">
                      {previewBmi > 0 ? previewBmi : '—'} <span className="text-xs font-bold text-teal-700">kg/m²</span>
                    </div>
                  </div>
                  <div className="text-right">
                    <span className={`inline-block px-3 py-1 rounded-full text-xs font-extrabold border ${previewCategory.bg} ${previewCategory.color} ${previewCategory.border}`}>
                      {t(previewCategory.labelKey, previewCategory.defaultLabel)}
                    </span>
                  </div>
                </div>

                {/* Row 1: Height and Weight */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      {t('vitals.height', 'Height')} <span className="text-rose-500">*</span>
                    </label>
                    <div className="relative">
                      <input
                        type="number"
                        step="0.5"
                        min="30"
                        max="300"
                        value={heightCm}
                        onChange={e => setHeightCm(e.target.value)}
                        placeholder="175"
                        className={`w-full px-3.5 py-2.5 rounded-xl border bg-slate-50 font-bold text-slate-900 focus:bg-white focus:outline-none ${
                          formErrors.heightCm ? 'border-rose-400' : 'border-slate-200 focus:border-[#125B50]'
                        }`}
                      />
                      <span className="absolute right-3.5 top-2.5 text-slate-400 font-bold text-xs">cm</span>
                    </div>
                    {formErrors.heightCm && (
                      <p className="text-[11px] text-rose-600 font-semibold mt-1">{formErrors.heightCm}</p>
                    )}
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      {t('vitals.weight', 'Weight')} <span className="text-rose-500">*</span>
                    </label>
                    <div className="relative">
                      <input
                        type="number"
                        step="0.1"
                        min="1"
                        max="500"
                        value={weightKg}
                        onChange={e => setWeightKg(e.target.value)}
                        placeholder="72"
                        className={`w-full px-3.5 py-2.5 rounded-xl border bg-slate-50 font-bold text-slate-900 focus:bg-white focus:outline-none ${
                          formErrors.weightKg ? 'border-rose-400' : 'border-slate-200 focus:border-[#125B50]'
                        }`}
                      />
                      <span className="absolute right-3.5 top-2.5 text-slate-400 font-bold text-xs">kg</span>
                    </div>
                    {formErrors.weightKg && (
                      <p className="text-[11px] text-rose-600 font-semibold mt-1">{formErrors.weightKg}</p>
                    )}
                  </div>
                </div>

                {/* Row 2: Blood Pressure (Systolic / Diastolic) */}
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    {t('vitals.bp_label', 'Blood Pressure (Systolic / Diastolic)')}
                  </label>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="relative">
                      <input
                        type="number"
                        min="50"
                        max="260"
                        value={systolic}
                        onChange={e => setSystolic(e.target.value)}
                        placeholder="120 (Systolic)"
                        className="w-full px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 font-bold text-slate-900 focus:bg-white focus:outline-none focus:border-[#125B50]"
                      />
                      <span className="absolute right-3 top-2 text-slate-400 font-bold text-[10px]">Sys</span>
                    </div>
                    <div className="relative">
                      <input
                        type="number"
                        min="30"
                        max="160"
                        value={diastolic}
                        onChange={e => setDiastolic(e.target.value)}
                        placeholder="80 (Diastolic)"
                        className="w-full px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 font-bold text-slate-900 focus:bg-white focus:outline-none focus:border-[#125B50]"
                      />
                      <span className="absolute right-3 top-2 text-slate-400 font-bold text-[10px]">Dia</span>
                    </div>
                  </div>
                  {(formErrors.systolic || formErrors.diastolic) && (
                    <p className="text-[11px] text-rose-600 font-semibold mt-1">
                      {formErrors.systolic || formErrors.diastolic}
                    </p>
                  )}
                </div>

                {/* Row 3: Heart Rate, Temperature, SpO2 */}
                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      {t('vitals.heart_rate', 'Heart Rate')}
                    </label>
                    <div className="relative">
                      <input
                        type="number"
                        min="30"
                        max="250"
                        value={heartRate}
                        onChange={e => setHeartRate(e.target.value)}
                        placeholder="74"
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 font-bold text-slate-900 focus:bg-white focus:outline-none focus:border-[#125B50]"
                      />
                      <span className="absolute right-2.5 top-2 text-slate-400 font-bold text-[10px]">bpm</span>
                    </div>
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      {t('vitals.temperature', 'Temp')}
                    </label>
                    <div className="relative">
                      <input
                        type="number"
                        step="0.1"
                        min="90"
                        max="110"
                        value={temperature}
                        onChange={e => setTemperature(e.target.value)}
                        placeholder="98.4"
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 font-bold text-slate-900 focus:bg-white focus:outline-none focus:border-[#125B50]"
                      />
                      <span className="absolute right-2.5 top-2 text-slate-400 font-bold text-[10px]">°F</span>
                    </div>
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      {t('vitals.spo2', 'SpO₂')}
                    </label>
                    <div className="relative">
                      <input
                        type="number"
                        min="50"
                        max="100"
                        value={spo2}
                        onChange={e => setSpo2(e.target.value)}
                        placeholder="98"
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 font-bold text-slate-900 focus:bg-white focus:outline-none focus:border-[#125B50]"
                      />
                      <span className="absolute right-2.5 top-2 text-slate-400 font-bold text-[10px]">%</span>
                    </div>
                  </div>
                </div>

                {/* Clinical Notes */}
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    {t('vitals.notes_label', 'Clinical Notes (Optional)')}
                  </label>
                  <textarea
                    rows={2}
                    value={notes}
                    onChange={e => setNotes(e.target.value)}
                    placeholder={t('vitals.notes_placeholder', 'Add clinical observations, fasting status, or medication notes...')}
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 font-medium text-slate-900 focus:bg-white focus:outline-none focus:border-[#125B50]"
                  />
                </div>

                {/* Action Buttons */}
                <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setIsModalOpen(false)}
                    className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl transition-colors cursor-pointer"
                  >
                    {t('btn.cancel', 'Cancel')}
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="px-5 py-2 bg-[#125B50] hover:bg-[#0E483F] text-white font-bold rounded-xl shadow-xs transition-all flex items-center gap-2 cursor-pointer disabled:opacity-50"
                  >
                    {isSubmitting ? (
                      <span>{t('vitals.saving', 'Saving...')}</span>
                    ) : (
                      <>
                        <CheckCircle2 className="w-4 h-4" />
                        <span>{t('vitals.save_btn', 'Save Vitals')}</span>
                      </>
                    )}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
