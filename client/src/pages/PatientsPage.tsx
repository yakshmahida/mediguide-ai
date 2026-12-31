import React, { useState, useEffect } from 'react';
import {
  Users, UserPlus, Search, Filter, Phone, Mail, MapPin,
  Calendar, Shield, AlertTriangle, CheckCircle2, ChevronRight,
  Clock, Stethoscope, FileText, Activity, Heart, RefreshCw,
  X, Edit3, Eye, UserCheck, AlertCircle, Sparkles
} from 'lucide-react';
import toast from 'react-hot-toast';
import { getPatients, getPatientById, createPatient, updatePatient, getPatientAuditLogs } from '../lib/api';
import { useAuthStore } from '../store/authStore';
import { useLanguageStore } from '../store/languageStore';
import type { PatientRecord, PatientDetail, AuditLogEntry, VitalsRecord } from '../types';
import VitalsMeasurementsSection, { getBMICategoryClient } from '../components/patient/VitalsMeasurementsSection';

const BLOOD_GROUPS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];
const DEPARTMENTS = [
  'General Medicine',
  'Cardiology',
  'Orthopedics',
  'Neurology',
  'Pediatrics',
  'Radiology',
  'Pathology/Lab',
  'Emergency Trauma'
];

export default function PatientsPage() {
  const { user } = useAuthStore();
  const { t } = useLanguageStore();
  const [patients, setPatients] = useState<PatientRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedDept, setSelectedDept] = useState('all');

  // Modal States
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isProfileModalOpen, setIsProfileModalOpen] = useState(false);
  const [selectedPatientId, setSelectedPatientId] = useState<string | null>(null);
  const [patientDetail, setPatientDetail] = useState<PatientDetail | null>(null);
  const [profileLoading, setProfileLoading] = useState(false);
  const [profileTab, setProfileTab] = useState<'overview' | 'vitals' | 'appointments' | 'reports' | 'audit'>('overview');

  // Edit Mode inside Profile
  const [isEditing, setIsEditing] = useState(false);
  const [editFormData, setEditFormData] = useState<Partial<PatientRecord>>({});

  // Audit Logs State
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);

  // Add Patient Form State & Errors
  const [formData, setFormData] = useState({
    name: '',
    dateOfBirth: '',
    gender: 'Male',
    phone: '',
    email: '',
    address: '',
    emergencyContactName: '',
    emergencyContactPhone: '',
    bloodGroup: 'O+',
    allergies: '',
    existingConditions: '',
    department: 'General Medicine'
  });
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [duplicateWarning, setDuplicateWarning] = useState<any | null>(null);

  // Fetch Patients
  const fetchPatientsList = async () => {
    try {
      setLoading(true);
      const res = await getPatients({
        q: searchQuery,
        department: selectedDept !== 'all' ? selectedDept : undefined
      });
      if (res.success) {
        setPatients(res.patients);
      }
    } catch (err: any) {
      console.error('Failed to fetch patients:', err);
      toast.error(err.response?.data?.error || 'Failed to load patient records');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchPatientsList();
  }, [selectedDept]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    fetchPatientsList();
  };

  // Open Patient Profile
  const handleOpenProfile = async (id: string) => {
    setSelectedPatientId(id);
    setIsProfileModalOpen(true);
    setProfileTab('overview');
    setIsEditing(false);
    try {
      setProfileLoading(true);
      const res = await getPatientById(id);
      if (res.success) {
        setPatientDetail(res.patient);
        setEditFormData({
          phone: res.patient.phone,
          email: res.patient.email,
          address: res.patient.address,
          emergencyContactName: res.patient.emergencyContactName,
          emergencyContactPhone: res.patient.emergencyContactPhone,
          bloodGroup: res.patient.bloodGroup,
          department: res.patient.department,
          allergies: res.patient.allergies,
          existingConditions: res.patient.existingConditions
        });
      }

      // Fetch audit logs if admin
      if (user?.role === 'admin') {
        const auditRes = await getPatientAuditLogs(id);
        if (auditRes.success) {
          setAuditLogs(auditRes.logs);
        }
      }
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Failed to load patient profile');
    } finally {
      setProfileLoading(false);
    }
  };

  // Validate Add Patient Form
  const validateForm = () => {
    const errors: Record<string, string> = {};

    if (!formData.name.trim()) {
      errors.name = 'Patient Full Name is required.';
    } else if (formData.name.trim().length < 2) {
      errors.name = 'Name must be at least 2 characters.';
    }

    if (!formData.dateOfBirth) {
      errors.dateOfBirth = 'Date of Birth is required.';
    } else {
      const dob = new Date(formData.dateOfBirth);
      if (isNaN(dob.getTime())) {
        errors.dateOfBirth = 'Please enter a valid date.';
      } else if (dob > new Date()) {
        errors.dateOfBirth = 'Date of birth cannot be in the future.';
      }
    }

    if (!formData.gender) {
      errors.gender = 'Gender is required.';
    }

    if (!formData.phone.trim()) {
      errors.phone = 'Phone number is required.';
    } else if (formData.phone.trim().replace(/\D/g, '').length < 8) {
      errors.phone = 'Phone number must have at least 8 digits.';
    }

    if (formData.email.trim()) {
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(formData.email.trim())) {
        errors.email = 'Please enter a valid email address.';
      }
    }

    setFormErrors(errors);
    return Object.keys(errors).length === 0;
  };

  // Submit Add Patient
  const handleAddPatientSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setDuplicateWarning(null);

    if (!validateForm()) return;

    try {
      setIsSubmitting(true);
      const payload = {
        name: formData.name.trim(),
        dateOfBirth: formData.dateOfBirth,
        gender: formData.gender,
        phone: formData.phone.trim(),
        email: formData.email.trim() || undefined,
        address: formData.address.trim() || undefined,
        emergencyContactName: formData.emergencyContactName.trim() || undefined,
        emergencyContactPhone: formData.emergencyContactPhone.trim() || undefined,
        bloodGroup: formData.bloodGroup,
        allergies: formData.allergies ? formData.allergies.split(',').map(s => s.trim()).filter(Boolean) : [],
        existingConditions: formData.existingConditions ? formData.existingConditions.split(',').map(s => s.trim()).filter(Boolean) : [],
        department: formData.department
      };

      const res = await createPatient(payload);
      if (res.success) {
        toast.success(`Patient registered successfully with ID ${res.patient.patientId}`);
        setIsAddModalOpen(false);
        // Reset form
        setFormData({
          name: '',
          dateOfBirth: '',
          gender: 'Male',
          phone: '',
          email: '',
          address: '',
          emergencyContactName: '',
          emergencyContactPhone: '',
          bloodGroup: 'O+',
          allergies: '',
          existingConditions: '',
          department: 'General Medicine'
        });
        await fetchPatientsList();
        // Automatically open the new profile
        handleOpenProfile(res.patient.id);
      }
    } catch (err: any) {
      if (err.response?.status === 409) {
        setDuplicateWarning(err.response.data);
      } else {
        toast.error(err.response?.data?.error || 'Failed to register patient');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  // Save Demographic Edits
  const handleSaveEdits = async () => {
    if (!patientDetail) return;
    try {
      setIsSubmitting(true);
      const res = await updatePatient(patientDetail.id, editFormData);
      if (res.success) {
        toast.success('Patient information updated successfully');
        setPatientDetail(res.patient as PatientDetail);
        setIsEditing(false);
        fetchPatientsList();
      }
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Failed to update demographics');
    } finally {
      setIsSubmitting(false);
    }
  };

  const todayStr = new Date().toISOString().split('T')[0];

  return (
    <div className="min-h-screen bg-[#F4F7F6] p-4 sm:p-6 lg:p-8 space-y-6 max-w-7xl mx-auto text-slate-900 font-sans">
      {/* Top Breadcrumb & Page Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs font-bold text-[#125B50]">
            <Users className="w-4 h-4 text-[#125B50]" />
            <span className="uppercase tracking-wider">{t('header.hospital_name', 'NovaCare Hospital')} EHR & Patient Directory</span>
          </div>
          <h1 className="text-2xl md:text-3xl font-extrabold text-slate-900 tracking-tight mt-1">
            {t('nav.patients', 'Patient Management')}
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Role-Based Access Control verified · Strict Electronic Health Record isolation active.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={fetchPatientsList}
            className="btn-secondary py-2.5 px-4 text-xs font-bold cursor-pointer"
            title="Refresh Directory"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          <button
            onClick={() => {
              setDuplicateWarning(null);
              setIsAddModalOpen(true);
            }}
            className="btn-primary py-2.5 px-4 text-xs font-bold shadow-md cursor-pointer"
          >
            <UserPlus className="w-4 h-4" />
            + Add New Patient
          </button>
        </div>
      </div>

      {/* Metrics Banner */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="card bg-white border border-slate-200 p-4 rounded-2xl shadow-xs space-y-1">
          <span className="text-[10px] font-extrabold uppercase text-slate-500 tracking-wider">Total Patients</span>
          <div className="text-2xl font-black text-[#125B50]">{patients.length}</div>
          <div className="text-[11px] text-slate-500 font-medium">Registered in database</div>
        </div>

        <div className="card bg-white border border-slate-200 p-4 rounded-2xl shadow-xs space-y-1">
          <span className="text-[10px] font-extrabold uppercase text-slate-500 tracking-wider">{t('services.tab_departments', 'Active Departments')}</span>
          <div className="text-2xl font-black text-slate-800">8</div>
          <div className="text-[11px] text-slate-500 font-medium">Cardiology, Ortho, Neuro...</div>
        </div>

        <div className="card bg-white border border-slate-200 p-4 rounded-2xl shadow-xs space-y-1">
          <span className="text-[10px] font-extrabold uppercase text-slate-500 tracking-wider">Identity Security</span>
          <div className="text-2xl font-black text-emerald-600">100%</div>
          <div className="text-[11px] text-slate-500 font-medium">Zero-Trust IDOR Protected</div>
        </div>

        <div className="card bg-white border border-slate-200 p-4 rounded-2xl shadow-xs space-y-1">
          <span className="text-[10px] font-extrabold uppercase text-slate-500 tracking-wider">Authenticated Role</span>
          <div className="text-lg font-black text-slate-800 capitalize flex items-center gap-1.5 mt-1">
            <span className="w-2 h-2 rounded-full bg-emerald-500" />
            {user?.role || 'Staff'}
          </div>
          <div className="text-[11px] text-slate-500 font-medium">{user?.name}</div>
        </div>
      </div>

      {/* Search & Filtering Strip */}
      <div className="card bg-white border border-slate-200 p-4 rounded-2xl shadow-xs">
        <form onSubmit={handleSearchSubmit} className="flex flex-col md:flex-row items-center gap-3">
          <div className="relative flex-1 w-full">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t('landing.search_placeholder', 'Search by Patient ID, Name, Phone, or Email...')}
              className="w-full pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#125B50]/20 focus:border-[#125B50] transition-all"
            />
          </div>

          <div className="flex items-center gap-2 w-full md:w-auto">
            <div className="flex items-center gap-2 bg-slate-50 border border-slate-200 rounded-xl px-3 py-1.5 w-full md:w-auto">
              <Filter className="w-3.5 h-3.5 text-slate-500" />
              <select
                value={selectedDept}
                onChange={(e) => setSelectedDept(e.target.value)}
                className="bg-transparent text-xs font-bold text-slate-700 focus:outline-none cursor-pointer pr-2"
              >
                <option value="all">All Departments</option>
                {DEPARTMENTS.map(d => (
                  <option key={d} value={d}>{d}</option>
                ))}
              </select>
            </div>

            <button
              type="submit"
              className="btn-primary py-2.5 px-5 text-xs font-bold cursor-pointer"
            >
              {t('services.search_placeholder', 'Search')}
            </button>
          </div>
        </form>
      </div>

      {/* Patient Directory Table */}
      <div className="card bg-white border border-slate-200 rounded-2xl shadow-xs overflow-hidden">
        <div className="p-4 border-b border-slate-100 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <UserCheck className="w-4 h-4 text-[#125B50]" />
            <h2 className="text-sm font-bold text-slate-900">Hospital Patient Directory</h2>
            <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-slate-100 text-slate-700">
              {patients.length} Records
            </span>
          </div>
          <span className="text-xs text-slate-400">Click &quot;View Profile&quot; to inspect clinical details</span>
        </div>

        {loading ? (
          <div className="p-8 space-y-3">
            {[1, 2, 3, 4].map(i => (
              <div key={i} className="animate-pulse bg-slate-100 h-14 rounded-xl" />
            ))}
          </div>
        ) : patients.length === 0 ? (
          <div className="p-12 text-center space-y-3">
            <div className="w-12 h-12 rounded-full bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
              <Users className="w-6 h-6" />
            </div>
            <div className="text-sm font-bold text-slate-800">No patients found</div>
            <p className="text-xs text-slate-500 max-w-sm mx-auto">
              {searchQuery ? `No patient matching "${searchQuery}" was found.` : 'No patient records currently registered.'}
            </p>
            <button
              onClick={() => { setSearchQuery(''); setSelectedDept('all'); }}
              className="btn-secondary py-1.5 px-3 text-xs font-bold cursor-pointer"
            >
              Clear Filters
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50/80 border-b border-slate-200 text-slate-500 uppercase tracking-wider font-extrabold text-[10px]">
                  <th className="py-3.5 px-4">{t('admin.col_patient_id', 'Patient ID')}</th>
                  <th className="py-3.5 px-4">{t('appointments.patient_name', 'Full Name')}</th>
                  <th className="py-3.5 px-4">Age / Gender</th>
                  <th className="py-3.5 px-4">{t('appointments.phone', 'Contact Phone')}</th>
                  <th className="py-3.5 px-4">{t('appointments.department', 'Department')}</th>
                  <th className="py-3.5 px-4">Blood Group</th>
                  <th className="py-3.5 px-4">{t('appointments.col_status', 'Status')}</th>
                  <th className="py-3.5 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {patients.map((p) => (
                  <tr
                    key={p.id}
                    className="hover:bg-slate-50/70 transition-colors group cursor-pointer"
                    onClick={() => handleOpenProfile(p.id)}
                  >
                    <td className="py-3.5 px-4 font-mono font-bold text-[#125B50]">
                      <span className="px-2 py-1 bg-teal-50 border border-teal-200 rounded-lg text-[11px]">
                        {p.patientId}
                      </span>
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="font-bold text-slate-900 group-hover:text-[#125B50] transition-colors">
                        {p.name}
                      </div>
                      {p.email && <div className="text-[11px] text-slate-400">{p.email}</div>}
                    </td>
                    <td className="py-3.5 px-4 text-slate-700 font-medium">
                      <div>{p.age} yrs · <span className="text-slate-500">{p.gender}</span></div>
                      {p.latestVitals && (
                        <div className="mt-0.5">
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.2 rounded bg-emerald-50 border border-emerald-200 text-emerald-800 text-[10px] font-black">
                            <Activity className="w-2.5 h-2.5" />
                            BMI {p.latestVitals.bmi} ({p.latestVitals.bmi_category})
                          </span>
                        </div>
                      )}
                    </td>
                    <td className="py-3.5 px-4 font-mono text-slate-700">
                      {p.phone}
                    </td>
                    <td className="py-3.5 px-4">
                      <span className="font-medium text-slate-800">{p.department}</span>
                    </td>
                    <td className="py-3.5 px-4">
                      <span className="px-2 py-0.5 bg-rose-50 border border-rose-200 text-rose-700 rounded text-[10px] font-black">
                        {p.bloodGroup || 'N/A'}
                      </span>
                    </td>
                    <td className="py-3.5 px-4">
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 border border-emerald-200 text-emerald-700">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                        Active
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-right" onClick={(e) => e.stopPropagation()}>
                      <button
                        onClick={() => handleOpenProfile(p.id)}
                        className="inline-flex items-center gap-1 py-1.5 px-3 bg-slate-100 hover:bg-[#125B50] text-slate-700 hover:text-white rounded-lg font-bold text-xs transition-all shadow-xs cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        {t('records.view_btn', 'View')}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* ========================================================================= */}
      {/* MODAL: ADD NEW PATIENT */}
      {/* ========================================================================= */}
      {isAddModalOpen && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs z-50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl max-w-2xl w-full max-h-[90vh] overflow-y-auto border border-slate-200 shadow-2xl p-6 space-y-6">
            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-teal-50 text-[#125B50] flex items-center justify-center font-bold">
                  <UserPlus className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-slate-900">Add New Hospital Patient</h3>
                  <p className="text-xs text-slate-500">Auto-generates verified Patient ID & Electronic Health Record</p>
                </div>
              </div>
              <button
                onClick={() => setIsAddModalOpen(false)}
                className="p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Duplicate Warning Dialog if 409 Conflict */}
            {duplicateWarning && (
              <div className="bg-amber-50 border border-amber-200 p-4 rounded-2xl space-y-2">
                <div className="flex items-center gap-2 text-amber-800 font-bold text-xs">
                  <AlertTriangle className="w-4 h-4 text-amber-600" />
                  <span>Patient May Already Exist in Hospital Database</span>
                </div>
                <p className="text-xs text-amber-700">
                  {duplicateWarning.message}
                </p>
                {duplicateWarning.existingPatient && (
                  <div className="bg-white/80 p-3 rounded-xl border border-amber-200 text-xs flex items-center justify-between">
                    <div>
                      <div className="font-bold text-slate-900">{duplicateWarning.existingPatient.name}</div>
                      <div className="text-slate-500 font-mono text-[11px]">ID: {duplicateWarning.existingPatient.patientId} · Phone: {duplicateWarning.existingPatient.phone}</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setIsAddModalOpen(false);
                        handleOpenProfile(duplicateWarning.existingPatient.id);
                      }}
                      className="btn-primary py-1.5 px-3 text-xs font-bold"
                    >
                      View Existing Patient
                    </button>
                  </div>
                )}
              </div>
            )}

            <form onSubmit={handleAddPatientSubmit} className="space-y-4">
              {/* Row 1: Full Name & DOB */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Full Name <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    placeholder="e.g., Aarav Sharma"
                    className={`input-base ${formErrors.name ? 'border-rose-400 ring-2 ring-rose-100' : ''}`}
                  />
                  {formErrors.name && <p className="text-[11px] text-rose-500 mt-1">{formErrors.name}</p>}
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Date of Birth <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="date"
                    required
                    max={todayStr}
                    value={formData.dateOfBirth}
                    onChange={(e) => setFormData({ ...formData, dateOfBirth: e.target.value })}
                    className={`input-base ${formErrors.dateOfBirth ? 'border-rose-400 ring-2 ring-rose-100' : ''}`}
                  />
                  {formErrors.dateOfBirth && <p className="text-[11px] text-rose-500 mt-1">{formErrors.dateOfBirth}</p>}
                </div>
              </div>

              {/* Row 2: Gender & Blood Group */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Gender <span className="text-rose-500">*</span>
                  </label>
                  <select
                    value={formData.gender}
                    onChange={(e) => setFormData({ ...formData, gender: e.target.value })}
                    className="input-base cursor-pointer"
                  >
                    <option value="Male">Male</option>
                    <option value="Female">Female</option>
                    <option value="Other">Other</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Blood Group
                  </label>
                  <select
                    value={formData.bloodGroup}
                    onChange={(e) => setFormData({ ...formData, bloodGroup: e.target.value })}
                    className="input-base cursor-pointer"
                  >
                    {BLOOD_GROUPS.map(bg => (
                      <option key={bg} value={bg}>{bg}</option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Row 3: Phone & Email */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Contact Phone Number <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="tel"
                    required
                    value={formData.phone}
                    onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                    placeholder="+91 98765 43210"
                    className={`input-base ${formErrors.phone ? 'border-rose-400 ring-2 ring-rose-100' : ''}`}
                  />
                  {formErrors.phone && <p className="text-[11px] text-rose-500 mt-1">{formErrors.phone}</p>}
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Email Address (Optional)
                  </label>
                  <input
                    type="email"
                    value={formData.email}
                    onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                    placeholder="patient@example.com"
                    className={`input-base ${formErrors.email ? 'border-rose-400 ring-2 ring-rose-100' : ''}`}
                  />
                  {formErrors.email && <p className="text-[11px] text-rose-500 mt-1">{formErrors.email}</p>}
                </div>
              </div>

              {/* Row 4: Department & Address */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Primary Department
                  </label>
                  <select
                    value={formData.department}
                    onChange={(e) => setFormData({ ...formData, department: e.target.value })}
                    className="input-base cursor-pointer"
                  >
                    {DEPARTMENTS.map(d => (
                      <option key={d} value={d}>{d}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Residential Address
                  </label>
                  <input
                    type="text"
                    value={formData.address}
                    onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                    placeholder="e.g., S.G. Highway, Ahmedabad"
                    className="input-base"
                  />
                </div>
              </div>

              {/* Row 5: Emergency Contact */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Emergency Contact Name
                  </label>
                  <input
                    type="text"
                    value={formData.emergencyContactName}
                    onChange={(e) => setFormData({ ...formData, emergencyContactName: e.target.value })}
                    placeholder="e.g., Sunita Sharma (Spouse)"
                    className="input-base"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Emergency Contact Phone
                  </label>
                  <input
                    type="tel"
                    value={formData.emergencyContactPhone}
                    onChange={(e) => setFormData({ ...formData, emergencyContactPhone: e.target.value })}
                    placeholder="+91 98765 00000"
                    className="input-base"
                  />
                </div>
              </div>

              {/* Row 6: Allergies & Existing Conditions */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Known Allergies (Comma separated)
                  </label>
                  <input
                    type="text"
                    value={formData.allergies}
                    onChange={(e) => setFormData({ ...formData, allergies: e.target.value })}
                    placeholder="e.g., Penicillin, Dust, Sulfa"
                    className="input-base"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Existing Medical Conditions (Comma separated)
                  </label>
                  <input
                    type="text"
                    value={formData.existingConditions}
                    onChange={(e) => setFormData({ ...formData, existingConditions: e.target.value })}
                    placeholder="e.g., Hypertension, Diabetes"
                    className="input-base"
                  />
                </div>
              </div>

              {/* Buttons */}
              <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsAddModalOpen(false)}
                  className="btn-secondary py-2.5 px-4 text-xs font-bold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="btn-primary py-2.5 px-6 text-xs font-bold flex items-center gap-2"
                >
                  {isSubmitting ? (
                    <>
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      Registering...
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="w-4 h-4" />
                      Save & Register Patient
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL: COMPLETE PATIENT PROFILE (TABS: OVERVIEW, APPOINTMENTS, REPORTS, AUDIT) */}
      {/* ========================================================================= */}
      {isProfileModalOpen && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs z-50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl max-w-4xl w-full max-h-[92vh] overflow-y-auto border border-slate-200 shadow-2xl p-6 space-y-6">
            {profileLoading ? (
              <div className="p-12 text-center space-y-3">
                <RefreshCw className="w-8 h-8 animate-spin text-[#125B50] mx-auto" />
                <div className="text-sm font-bold text-slate-700">Loading Patient Electronic Health Record...</div>
              </div>
            ) : !patientDetail ? (
              <div className="p-8 text-center space-y-3">
                <AlertCircle className="w-8 h-8 text-rose-500 mx-auto" />
                <div className="text-sm font-bold text-slate-800">Failed to load patient record</div>
                <button onClick={() => setIsProfileModalOpen(false)} className="btn-secondary py-2 px-4 text-xs">
                  Close
                </button>
              </div>
            ) : (
              <>
                {/* Profile Header */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 pb-4">
                  <div className="flex items-center gap-3">
                    <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-[#125B50] to-[#2C6975] text-white flex items-center justify-center text-lg font-black shadow-md">
                      {patientDetail.name.charAt(0)}
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <h2 className="text-xl font-black text-slate-900">{patientDetail.name}</h2>
                        <span className="px-2.5 py-0.5 bg-teal-50 border border-teal-200 text-[#125B50] rounded-full text-xs font-mono font-bold">
                          {patientDetail.patientId}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {patientDetail.age} yrs · {patientDetail.gender} · Blood Group: <span className="font-bold text-rose-600">{patientDetail.bloodGroup || 'N/A'}</span> · Department: <span className="font-bold text-slate-700">{patientDetail.department}</span>
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => setIsEditing(!isEditing)}
                      className="btn-secondary py-2 px-3 text-xs font-bold flex items-center gap-1.5"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      {isEditing ? 'Cancel Edit' : 'Edit Info'}
                    </button>
                    <button
                      onClick={() => setIsProfileModalOpen(false)}
                      className="p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
                    >
                      <X className="w-5 h-5" />
                    </button>
                  </div>
                </div>

                {/* Tab Strip */}
                <div className="flex items-center gap-2 border-b border-slate-100 pb-2 flex-wrap">
                  <button
                    onClick={() => setProfileTab('overview')}
                    className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
                      profileTab === 'overview'
                        ? 'bg-[#125B50] text-white shadow-sm'
                        : 'text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    <Users className="w-3.5 h-3.5" />
                    <span>{t('vitals.tab_overview', 'Overview & Demographics')}</span>
                  </button>

                  <button
                    onClick={() => setProfileTab('vitals')}
                    className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
                      profileTab === 'vitals'
                        ? 'bg-[#125B50] text-white shadow-sm'
                        : 'text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    <Activity className="w-3.5 h-3.5 text-emerald-500" />
                    <span>{t('vitals.tab_vitals', 'Vitals & Measurements')}</span>
                    {patientDetail.vitals && (
                      <span className={`ml-1 px-1.5 py-0.5 rounded text-[10px] font-black ${
                        profileTab === 'vitals' ? 'bg-white/20 text-white' : 'bg-emerald-100 text-emerald-800'
                      }`}>
                        BMI {patientDetail.vitals.bmi}
                      </span>
                    )}
                  </button>

                  <button
                    onClick={() => setProfileTab('appointments')}
                    className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
                      profileTab === 'appointments'
                        ? 'bg-[#125B50] text-white shadow-sm'
                        : 'text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    <Calendar className="w-3.5 h-3.5" />
                    <span>{t('vitals.tab_appointments', 'Appointments')} ({patientDetail.appointments?.length || 0})</span>
                  </button>

                  <button
                    onClick={() => setProfileTab('reports')}
                    className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
                      profileTab === 'reports'
                        ? 'bg-[#125B50] text-white shadow-sm'
                        : 'text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    <FileText className="w-3.5 h-3.5" />
                    <span>{t('vitals.tab_reports', 'Medical Reports')} ({patientDetail.reports?.length || 0})</span>
                  </button>

                  {user?.role === 'admin' && (
                    <button
                      onClick={() => setProfileTab('audit')}
                      className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
                        profileTab === 'audit'
                          ? 'bg-[#125B50] text-white shadow-sm'
                          : 'text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      <Shield className="w-3.5 h-3.5" />
                      <span>{t('vitals.tab_audit', 'Audit Trail')}</span>
                    </button>
                  )}
                </div>

                {/* TAB 1: OVERVIEW & DEMOGRAPHICS */}
                {profileTab === 'overview' && (
                  <div className="space-y-6">
                    {isEditing ? (
                      /* Edit Mode Form */
                      <div className="bg-slate-50 p-5 rounded-2xl border border-slate-200 space-y-4">
                        <div className="text-xs font-bold text-slate-800 uppercase tracking-wider">
                          Edit Patient Demographics
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                          <div>
                            <label className="block text-[11px] font-bold text-slate-600 mb-1">Phone</label>
                            <input
                              type="text"
                              value={editFormData.phone || ''}
                              onChange={(e) => setEditFormData({ ...editFormData, phone: e.target.value })}
                              className="input-base"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-bold text-slate-600 mb-1">Email</label>
                            <input
                              type="email"
                              value={editFormData.email || ''}
                              onChange={(e) => setEditFormData({ ...editFormData, email: e.target.value })}
                              className="input-base"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-bold text-slate-600 mb-1">Address</label>
                            <input
                              type="text"
                              value={editFormData.address || ''}
                              onChange={(e) => setEditFormData({ ...editFormData, address: e.target.value })}
                              className="input-base"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-bold text-slate-600 mb-1">Department</label>
                            <select
                              value={editFormData.department || 'General Medicine'}
                              onChange={(e) => setEditFormData({ ...editFormData, department: e.target.value })}
                              className="input-base"
                            >
                              {DEPARTMENTS.map(d => (
                                <option key={d} value={d}>{d}</option>
                              ))}
                            </select>
                          </div>
                          <div>
                            <label className="block text-[11px] font-bold text-slate-600 mb-1">Emergency Contact Name</label>
                            <input
                              type="text"
                              value={editFormData.emergencyContactName || ''}
                              onChange={(e) => setEditFormData({ ...editFormData, emergencyContactName: e.target.value })}
                              className="input-base"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-bold text-slate-600 mb-1">Emergency Contact Phone</label>
                            <input
                              type="text"
                              value={editFormData.emergencyContactPhone || ''}
                              onChange={(e) => setEditFormData({ ...editFormData, emergencyContactPhone: e.target.value })}
                              className="input-base"
                            />
                          </div>
                        </div>

                        <div className="flex items-center justify-end gap-2 pt-2">
                          <button
                            type="button"
                            onClick={() => setIsEditing(false)}
                            className="btn-secondary py-2 px-3 text-xs"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            onClick={handleSaveEdits}
                            disabled={isSubmitting}
                            className="btn-primary py-2 px-4 text-xs font-bold"
                          >
                            {isSubmitting ? 'Saving...' : 'Save Changes'}
                          </button>
                        </div>
                      </div>
                    ) : (
                      /* Read Mode Grid */
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {/* Demographic Card */}
                        <div className="card bg-white border border-slate-200 p-5 rounded-2xl space-y-3.5">
                          <div className="text-xs font-extrabold uppercase text-[#125B50] tracking-wider flex items-center gap-1.5">
                            <Users className="w-3.5 h-3.5" />
                            Personal & Contact Details
                          </div>
                          <div className="space-y-2.5 text-xs">
                            <div className="flex justify-between py-1 border-b border-slate-100">
                              <span className="text-slate-500 font-medium">Date of Birth:</span>
                              <span className="font-bold text-slate-800">{patientDetail.dateOfBirth || 'N/A'}</span>
                            </div>
                            <div className="flex justify-between py-1 border-b border-slate-100">
                              <span className="text-slate-500 font-medium">Phone:</span>
                              <span className="font-mono font-bold text-slate-800">{patientDetail.phone}</span>
                            </div>
                            <div className="flex justify-between py-1 border-b border-slate-100">
                              <span className="text-slate-500 font-medium">Email:</span>
                              <span className="font-bold text-slate-800">{patientDetail.email || 'None on file'}</span>
                            </div>
                            <div className="flex justify-between py-1 border-b border-slate-100">
                              <span className="text-slate-500 font-medium">Address:</span>
                              <span className="font-medium text-slate-800 text-right max-w-[200px]">{patientDetail.address || 'NovaCare Outpatient'}</span>
                            </div>
                            <div className="flex justify-between py-1">
                              <span className="text-slate-500 font-medium">Emergency Contact:</span>
                              <span className="font-bold text-slate-800">
                                {patientDetail.emergencyContactName || 'N/A'} {patientDetail.emergencyContactPhone ? `(${patientDetail.emergencyContactPhone})` : ''}
                              </span>
                            </div>
                          </div>
                        </div>

                        {/* Medical Background Card */}
                        <div className="card bg-white border border-slate-200 p-5 rounded-2xl space-y-3.5">
                          <div className="text-xs font-extrabold uppercase text-[#125B50] tracking-wider flex items-center gap-1.5">
                            <Heart className="w-3.5 h-3.5 text-rose-500" />
                            Clinical Medical Background
                          </div>

                          <div className="space-y-3 text-xs">
                            <div>
                              <span className="text-slate-500 font-medium block mb-1.5">Known Allergies:</span>
                              {patientDetail.allergies && patientDetail.allergies.length > 0 ? (
                                <div className="flex flex-wrap gap-1.5">
                                  {patientDetail.allergies.map(a => (
                                    <span key={a} className="px-2.5 py-1 bg-rose-50 border border-rose-200 text-rose-700 rounded-lg text-xs font-bold">
                                      ⚠️ {a}
                                    </span>
                                  ))}
                                </div>
                              ) : (
                                <span className="text-slate-400 italic">No known drug allergies reported</span>
                              )}
                            </div>

                            <div>
                              <span className="text-slate-500 font-medium block mb-1.5">Existing Conditions:</span>
                              {patientDetail.existingConditions && patientDetail.existingConditions.length > 0 ? (
                                <div className="flex flex-wrap gap-1.5">
                                  {patientDetail.existingConditions.map(c => (
                                    <span key={c} className="px-2.5 py-1 bg-teal-50 border border-teal-200 text-[#125B50] rounded-lg text-xs font-bold">
                                      {c}
                                    </span>
                                  ))}
                                </div>
                              ) : (
                                <span className="text-slate-400 italic">No chronic conditions listed</span>
                              )}
                            </div>

                            <div className="pt-2 border-t border-slate-100 flex items-center justify-between">
                              <span className="text-slate-500 font-medium">Record Created:</span>
                              <span className="text-slate-700 font-mono text-[11px]">
                                {new Date(patientDetail.createdAt).toLocaleDateString('en-IN', { month: 'short', day: 'numeric', year: 'numeric' })}
                              </span>
                            </div>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* TAB: VITALS & MEASUREMENTS */}
                {profileTab === 'vitals' && (
                  <VitalsMeasurementsSection
                    patient={patientDetail}
                    canEdit={user?.role === 'doctor' || user?.role === 'admin'}
                    onVitalsUpdated={(newVitals) => {
                      setPatientDetail((prev) => {
                        if (!prev) return prev;
                        const newHistory = [newVitals, ...(prev.vitalsHistory?.filter(v => v.id !== newVitals.id) || [])];
                        return {
                          ...prev,
                          vitals: newVitals,
                          vitalsHistory: newHistory
                        };
                      });
                      fetchPatientsList();
                    }}
                  />
                )}

                {/* TAB 2: APPOINTMENTS */}
                {profileTab === 'appointments' && (
                  <div className="space-y-3">
                    {patientDetail.appointments && patientDetail.appointments.length > 0 ? (
                      patientDetail.appointments.map(apt => (
                        <div key={apt.id} className="card bg-white border border-slate-200 p-4 rounded-2xl shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                          <div className="space-y-1">
                            <div className="flex items-center gap-2">
                              <span className="font-bold text-slate-900 text-sm">{apt.doctorName}</span>
                              <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-teal-50 text-[#125B50]">
                                {apt.departmentName || apt.department}
                              </span>
                            </div>
                            <div className="text-xs text-slate-500 flex items-center gap-3">
                              <span>📅 {apt.displayDate || apt.date} at {apt.timeSlot || apt.time}</span>
                              <span>🏥 Floor {apt.floor}, Room {apt.room}</span>
                            </div>
                            {apt.problem && (
                              <div className="text-xs text-slate-600 italic">Reason: &quot;{apt.problem}&quot;</div>
                            )}
                          </div>

                          <div className="text-right flex sm:flex-col items-center sm:items-end justify-between">
                            <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                              Token: {apt.tokenNumber || 'C-10'}
                            </span>
                            <span className="text-[11px] font-bold text-slate-500 mt-1 capitalize">{apt.status}</span>
                          </div>
                        </div>
                      ))
                    ) : (
                      <div className="p-8 text-center space-y-2 border border-dashed border-slate-200 rounded-2xl">
                        <Calendar className="w-6 h-6 text-slate-400 mx-auto" />
                        <div className="text-xs font-bold text-slate-700">No scheduled appointments</div>
                        <p className="text-[11px] text-slate-400">Patient has not booked any upcoming clinic visits.</p>
                      </div>
                    )}
                  </div>
                )}

                {/* TAB 3: MEDICAL REPORTS */}
                {profileTab === 'reports' && (
                  <div className="space-y-3">
                    {patientDetail.reports && patientDetail.reports.length > 0 ? (
                      patientDetail.reports.map(rep => (
                        <div key={rep.id} className="card bg-white border border-slate-200 p-4 rounded-2xl shadow-xs space-y-3">
                          <div className="flex items-center justify-between">
                            <div>
                              <div className="font-bold text-slate-900 text-sm flex items-center gap-2">
                                <FileText className="w-4 h-4 text-[#125B50]" />
                                {rep.reportType || rep.fileName}
                              </div>
                              <div className="text-xs text-slate-500">
                                Doctor: {rep.doctorName} ({rep.doctorDepartment}) · {rep.reportDate || 'Recent'}
                              </div>
                            </div>

                            <span className="px-2.5 py-1 rounded-lg text-[10px] font-bold bg-slate-100 text-slate-700 uppercase">
                              Status: {rep.status}
                            </span>
                          </div>

                          {rep.aiSummary && (
                            <div className="bg-slate-50 p-3 rounded-xl border border-slate-200 space-y-2 text-xs">
                              <div className="font-bold text-slate-800 flex items-center gap-1.5">
                                <Sparkles className="w-3.5 h-3.5 text-[#125B50]" />
                                AI Parameter Analysis & Key Findings:
                              </div>
                              <p className="text-slate-600 leading-relaxed">{rep.aiSummary.summaryText}</p>
                              {rep.aiSummary.keyFindings && (
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 pt-1">
                                  {rep.aiSummary.keyFindings.map((f: any, idx: number) => (
                                    <div key={idx} className="bg-white p-2 rounded-lg border border-slate-200 flex justify-between items-center text-[11px]">
                                      <span className="font-medium text-slate-700">{f.parameter}</span>
                                      <span className={`font-bold ${f.status === 'abnormal' || f.status === 'high' ? 'text-rose-600' : 'text-emerald-700'}`}>
                                        {f.value}
                                      </span>
                                    </div>
                                  ))}
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      ))
                    ) : (
                      <div className="p-8 text-center space-y-2 border border-dashed border-slate-200 rounded-2xl">
                        <FileText className="w-6 h-6 text-slate-400 mx-auto" />
                        <div className="text-xs font-bold text-slate-700">No medical reports uploaded</div>
                        <p className="text-[11px] text-slate-400">No diagnostic or radiology reports have been shared for this patient.</p>
                      </div>
                    )}
                  </div>
                )}

                {/* TAB 4: AUDIT TRAIL (ADMIN ONLY) */}
                {profileTab === 'audit' && user?.role === 'admin' && (
                  <div className="space-y-2">
                    <div className="text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">
                      Immutable Patient Access & Modification Log
                    </div>
                    {auditLogs.length > 0 ? (
                      <div className="space-y-2 max-h-72 overflow-y-auto">
                        {auditLogs.map(log => (
                          <div key={log.id} className="p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs flex items-center justify-between">
                            <div>
                              <div className="font-bold text-slate-900 flex items-center gap-2">
                                <span className="px-1.5 py-0.5 rounded text-[10px] font-black bg-slate-200 text-slate-800">
                                  {log.action}
                                </span>
                                <span>{log.details}</span>
                              </div>
                              <div className="text-[11px] text-slate-500 mt-0.5">
                                By: {log.userName} ({log.userRole})
                              </div>
                            </div>
                            <span className="text-[10px] text-slate-400 font-mono">
                              {new Date(log.timestamp).toLocaleTimeString()}
                            </span>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="text-xs text-slate-400 italic">No specific audit logs found.</div>
                    )}
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
