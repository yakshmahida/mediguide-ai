import React, { useEffect, useState } from 'react';
import { X, User, Phone, Mail, MapPin, Shield, Save, Loader2, HeartPulse } from 'lucide-react';
import toast from 'react-hot-toast';
import { getPatientById, updatePatient } from '../../lib/api';
import { useAuthStore } from '../../store/authStore';
import type { PatientDetail } from '../../types';

interface ProfileModalProps {
  open: boolean;
  onClose: () => void;
}

export default function ProfileModal({ open, onClose }: ProfileModalProps) {
  const { user } = useAuthStore();
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [profile, setProfile] = useState<PatientDetail | null>(null);
  const [form, setForm] = useState({
    phone: '',
    email: '',
    address: '',
    emergencyContactName: '',
    emergencyContactPhone: '',
  });

  useEffect(() => {
    if (!open || !user || user.role !== 'patient') return;
    const pid = user.patientId || user.id;
    setLoading(true);
    getPatientById(pid)
      .then((res) => {
        if (res.success && res.patient) {
          setProfile(res.patient);
          setForm({
            phone: res.patient.phone || '',
            email: res.patient.email || user.email || '',
            address: res.patient.address || '',
            emergencyContactName: res.patient.emergencyContactName || '',
            emergencyContactPhone: res.patient.emergencyContactPhone || '',
          });
        }
      })
      .catch(() => {
        toast.error('Could not load patient profile.');
      })
      .finally(() => setLoading(false));
  }, [open, user]);

  if (!open || !user) return null;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    setSaving(true);
    try {
      const res = await updatePatient(profile.patientId, {
        phone: form.phone,
        email: form.email,
        address: form.address,
        emergencyContactName: form.emergencyContactName,
        emergencyContactPhone: form.emergencyContactPhone,
      });
      if (res.success) {
        toast.success('Profile updated successfully!');
        onClose();
      }
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Failed to update profile');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
      <div className="w-full max-w-lg bg-white rounded-3xl shadow-2xl border border-slate-100 overflow-hidden text-slate-900">
        <div className="flex items-center justify-between px-6 py-4 bg-[#125B50] text-white">
          <div className="flex items-center gap-2.5">
            <User className="w-5 h-5" />
            <div>
              <h2 className="text-sm font-bold">My Patient Profile</h2>
              <p className="text-[11px] text-teal-100">{profile?.patientId || user.patientId || 'Account Settings'}</p>
            </div>
          </div>
          <button onClick={onClose} className="p-1.5 text-teal-100 hover:text-white rounded-lg cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 text-xs space-y-4 max-h-[75vh] overflow-y-auto">
          {loading ? (
            <div className="py-10 flex items-center justify-center gap-2 text-slate-500">
              <Loader2 className="w-4 h-4 animate-spin" /> Loading profile from PostgreSQL...
            </div>
          ) : (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                  <div className="text-[10px] font-bold uppercase text-slate-400">Name</div>
                  <div className="font-bold text-slate-900 truncate mt-0.5">{profile?.name || user.name}</div>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                  <div className="text-[10px] font-bold uppercase text-slate-400">Blood Group</div>
                  <div className="font-bold text-[#125B50] mt-0.5">{profile?.bloodGroup || '—'}</div>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                  <div className="text-[10px] font-bold uppercase text-slate-400">Latest BP</div>
                  <div className="font-bold text-slate-900 mt-0.5 flex items-center gap-1">
                    <HeartPulse className="w-3.5 h-3.5 text-rose-500" />
                    {profile?.vitals ? `${profile.vitals.blood_pressure_systolic}/${profile.vitals.blood_pressure_diastolic}` : '—'}
                  </div>
                </div>
              </div>

              <form onSubmit={handleSave} className="space-y-3">
                <div>
                  <label className="font-bold text-slate-700 flex items-center gap-1 mb-1">
                    <Phone className="w-3.5 h-3.5 text-[#125B50]" /> Phone Number
                  </label>
                  <input
                    type="text"
                    value={form.phone}
                    onChange={e => setForm(f => ({ ...f, phone: e.target.value }))}
                    className="input-base text-xs"
                    required
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 flex items-center gap-1 mb-1">
                    <Mail className="w-3.5 h-3.5 text-[#125B50]" /> Email Address
                  </label>
                  <input
                    type="email"
                    value={form.email}
                    onChange={e => setForm(f => ({ ...f, email: e.target.value }))}
                    className="input-base text-xs"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 flex items-center gap-1 mb-1">
                    <MapPin className="w-3.5 h-3.5 text-[#125B50]" /> Residential Address
                  </label>
                  <input
                    type="text"
                    value={form.address}
                    onChange={e => setForm(f => ({ ...f, address: e.target.value }))}
                    className="input-base text-xs"
                    placeholder="Street, City, State"
                  />
                </div>
                <div className="pt-2 border-t border-slate-100 space-y-3">
                  <div className="text-[11px] font-bold text-[#125B50] flex items-center gap-1.5">
                    <Shield className="w-3.5 h-3.5" /> Emergency Contact
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <input
                      type="text"
                      value={form.emergencyContactName}
                      onChange={e => setForm(f => ({ ...f, emergencyContactName: e.target.value }))}
                      className="input-base text-xs"
                      placeholder="Contact Name"
                    />
                    <input
                      type="text"
                      value={form.emergencyContactPhone}
                      onChange={e => setForm(f => ({ ...f, emergencyContactPhone: e.target.value }))}
                      className="input-base text-xs"
                      placeholder="Contact Phone"
                    />
                  </div>
                </div>
                <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                  <button type="button" onClick={onClose} className="btn-secondary text-xs py-2 px-4 font-bold cursor-pointer">
                    Cancel
                  </button>
                  <button type="submit" disabled={saving || !profile} className="btn-primary text-xs py-2 px-5 font-bold flex items-center gap-1.5 cursor-pointer">
                    <Save className="w-3.5 h-3.5" /> {saving ? 'Saving...' : 'Save Changes'}
                  </button>
                </div>
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
