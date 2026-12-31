import React, { useState, useEffect, useRef } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Compass, Lock, Mail, User, Stethoscope, Shield, ArrowRight,
  CheckCircle2, AlertCircle, Eye, EyeOff, X, KeyRound, RefreshCw,
  Clock, ShieldCheck
} from 'lucide-react';
import toast from 'react-hot-toast';
import {
  loginUser,
  registerUser,
  requestPasswordResetOtp,
  verifyPasswordResetOtp,
  resetPassword
} from '../lib/api';
import { useAuthStore } from '../store/authStore';
import { useLanguageStore } from '../store/languageStore';
import LanguageSelector from '../components/layout/LanguageSelector';

type AuthMode = 'login' | 'register';
type ForgotStep = 'email' | 'otp' | 'new_password' | 'success';

export default function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { login } = useAuthStore();
  const { t } = useLanguageStore();

  const DEMO_PERSONAS = [
    { label: t('login.role_patient', 'Patient'), email: 'patientA@demo.com', role: 'Patient', prefillPassword: true },
    { label: t('login.role_doctor', 'Doctor'), email: 'doctorA@demo.com', role: 'Doctor', prefillPassword: true },
  ];

  const [mode, setMode] = useState<AuthMode>('login');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Form fields
  const [emailOrUsername, setEmailOrUsername] = useState('patientA@demo.com');
  const [password, setPassword] = useState('Password@123');
  const [name, setName] = useState('');
  const [registerRole, setRegisterRole] = useState<'patient' | 'doctor'>('patient');
  const [department, setDepartment] = useState('Orthopedics');

  // Forgot Password state
  const [showForgotModal, setShowForgotModal] = useState(false);
  const [forgotStep, setForgotStep] = useState<ForgotStep>('email');
  const [forgotEmail, setForgotEmail] = useState('');
  const [otpDigits, setOtpDigits] = useState<string[]>(['', '', '', '', '', '']);
  const [resetToken, setResetToken] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [forgotLoading, setForgotLoading] = useState(false);
  const [forgotError, setForgotError] = useState<string | null>(null);
  const [countdown, setCountdown] = useState<number>(0);

  const otpInputRefs = useRef<(HTMLInputElement | null)[]>([]);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    if (countdown > 0) {
      timer = setTimeout(() => setCountdown(c => c - 1), 1000);
    }
    return () => clearTimeout(timer);
  }, [countdown]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;
    setErrorMessage(null);

    const identifier = emailOrUsername.trim();
    if (!identifier || !password) {
      setErrorMessage(t('login.error_creds', 'Please enter your email and password.'));
      return;
    }

    setLoading(true);
    try {
      if (mode === 'login') {
        const res = await loginUser({ email: identifier, password });
        login(res.user, res.token);
        toast.success(`${t('login.success_welcome', 'Welcome,')} ${res.user.name}`);

        const requestedPath = location.state?.from?.pathname;
        let destination = res.user.role === 'doctor' ? '/doctor' : '/assistant';

        if (requestedPath && requestedPath !== '/login' && requestedPath !== '/') {
          if (res.user.role === 'admin') {
            destination = requestedPath;
          } else if (res.user.role === 'doctor') {
            const doctorAllowed = ['/doctor', '/patients', '/appointments', '/reports', '/map', '/services', '/assistant', '/navigation'];
            if (doctorAllowed.some(r => requestedPath.startsWith(r))) {
              destination = requestedPath;
            }
          } else if (res.user.role === 'patient') {
            const patientAllowed = ['/assistant', '/appointments', '/reports', '/map', '/services', '/journey', '/navigation'];
            if (patientAllowed.some(r => requestedPath.startsWith(r))) {
              destination = requestedPath;
            }
          }
        }

        navigate(destination, { replace: true });
      } else {
        if (!name.trim()) {
          setErrorMessage(t('login.error_name', 'Please enter your full name.'));
          setLoading(false);
          return;
        }

        if (password.length < 8) {
          setErrorMessage(t('login.error_password_length', 'Password must be at least 8 characters long.'));
          setLoading(false);
          return;
        }

        const res = await registerUser({
          name: name.trim(),
          email: identifier,
          password,
          role: registerRole,
          department: registerRole === 'doctor' ? department : undefined
        });

        login(res.user, res.token);
        toast.success(t('login.success_register', 'Registration complete!'));
        navigate(res.user.role === 'doctor' ? '/doctor' : '/assistant', { replace: true });
      }
    } catch (err: any) {
      setErrorMessage(err.response?.data?.error || t('login.error_auth_failed', 'Authentication failed. Please verify credentials.'));
    } finally {
      setLoading(false);
    }
  };

  const handleSelectPersona = (p: typeof DEMO_PERSONAS[0]) => {
    setEmailOrUsername(p.email);
    setPassword(p.prefillPassword ? 'Password@123' : '');
    setMode('login');
  };

  // Forgot password OTP workflows
  const handleRequestOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setForgotLoading(true);
    setForgotError(null);
    try {
      const res = await requestPasswordResetOtp(forgotEmail.trim());
      if (res.success) {
        toast.success('OTP sent to your email');
        setForgotStep('otp');
        setCountdown(60);
      }
    } catch (err: any) {
      setForgotError(err.response?.data?.error || 'Could not send OTP');
    } finally {
      setForgotLoading(false);
    }
  };

  const handleVerifyOtp = async () => {
    const code = otpDigits.join('');
    if (code.length < 6) return;
    setForgotLoading(true);
    setForgotError(null);
    try {
      const res = await verifyPasswordResetOtp(forgotEmail.trim(), code);
      if (res.success && res.resetToken) {
        setResetToken(res.resetToken);
        setForgotStep('new_password');
      }
    } catch (err: any) {
      setForgotError(err.response?.data?.error || 'Invalid OTP code');
    } finally {
      setForgotLoading(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword.length < 8) {
      setForgotError(t('login.error_password_length', 'Password must be at least 8 characters long.'));
      return;
    }
    setForgotLoading(true);
    setForgotError(null);
    try {
      const res = await resetPassword({
        email: forgotEmail.trim(),
        resetToken,
        newPassword
      });
      if (res.success) {
        setForgotStep('success');
      }
    } catch (err: any) {
      setForgotError(err.response?.data?.error || 'Failed to reset password');
    } finally {
      setForgotLoading(false);
    }
  };

  return (
    <div className="relative min-h-screen bg-[#F6FAF7] dark:bg-[#0E181A] text-[#153238] dark:text-[#F4F8F6] flex flex-col justify-center py-12 px-4 sm:px-6 lg:px-8">
      {/* Top Bar with Language Selector */}
      <div className="absolute top-4 right-6 z-20">
        <LanguageSelector variant="header" />
      </div>

      {/* Background Gradients */}
      <div className="fixed inset-0 pointer-events-none z-0 overflow-hidden">
        <div className="absolute top-0 right-1/4 w-[600px] h-[600px] bg-[#E0ECDE]/80 dark:bg-[#2C6975]/15 rounded-full blur-[140px]" />
        <div className="absolute bottom-0 left-1/3 w-[550px] h-[550px] bg-[#CDE0C9]/40 dark:bg-[#68B2A0]/10 rounded-full blur-[140px]" />
      </div>

      <div className="relative z-10 sm:mx-auto sm:w-full sm:max-w-md">
        {/* Brand Logo */}
        <div className="text-center space-y-2">
          <div className="w-12 h-12 bg-gradient-to-tr from-[#2C6975] to-[#68B2A0] rounded-2xl flex items-center justify-center mx-auto text-white shadow-md shadow-[#2C6975]/20">
            <Compass className="w-6 h-6" />
          </div>
          <h2 className="text-2xl font-extrabold text-[#153238] dark:text-[#F4F8F6] tracking-tight">
            {t('login.title', 'NovaCare Hospital Portal')}
          </h2>
          <p className="text-xs font-semibold text-[#68B2A0]">
            {t('login.subtitle', 'Sign in to access your appointments, records, and wayfinding.')}
          </p>
        </div>

        {/* Demo Persona Quick Chips */}
        <div className="mt-6 card bg-white dark:bg-[#142427] border border-[#CDE0C9]/70 dark:border-[#244146] p-4 rounded-2xl shadow-subtle space-y-2">
          <div className="text-[10px] font-bold uppercase text-[#68B2A0] tracking-wider">
            {t('login.quick_personas', 'Quick Demo Personas')}:
          </div>
          <div className="flex flex-wrap gap-1.5">
            {DEMO_PERSONAS.map(p => (
              <button
                key={p.email}
                type="button"
                onClick={() => handleSelectPersona(p)}
                className={`px-2.5 py-1 rounded-lg text-xs font-semibold border transition-all cursor-pointer ${
                  emailOrUsername === p.email
                    ? 'bg-[#2C6975] text-white border-[#2C6975]'
                    : 'bg-[#F6FAF7] dark:bg-[#1C3337] text-[#3B5F66] dark:text-[#CDE0C9] border-[#CDE0C9]/60 dark:border-[#244146] hover:border-[#68B2A0]'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        {/* Auth Form Card */}
        <div className="mt-4 card bg-white dark:bg-[#142427] border border-[#CDE0C9]/70 dark:border-[#244146] p-6 sm:p-8 rounded-2xl shadow-subtle space-y-5">
          {/* Tab Switcher */}
          <div className="flex items-center gap-1 p-1 bg-[#E0ECDE]/50 dark:bg-[#1C3337] rounded-xl border border-[#CDE0C9] dark:border-[#244146] text-xs font-bold">
            <button
              type="button"
              onClick={() => { setMode('login'); setErrorMessage(null); }}
              className={`flex-1 py-1.5 rounded-lg transition-all cursor-pointer ${
                mode === 'login' ? 'bg-[#2C6975] text-white shadow-xs' : 'text-[#3B5F66] dark:text-[#CDE0C9]'
              }`}
            >
              {t('login.tab_signin', 'Sign In')}
            </button>
            <button
              type="button"
              onClick={() => { setMode('register'); setErrorMessage(null); }}
              className={`flex-1 py-1.5 rounded-lg transition-all cursor-pointer ${
                mode === 'register' ? 'bg-[#2C6975] text-white shadow-xs' : 'text-[#3B5F66] dark:text-[#CDE0C9]'
              }`}
            >
              {t('login.tab_register', 'Register Patient')}
            </button>
          </div>

          {errorMessage && (
            <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-600 dark:text-rose-400 text-xs font-semibold flex items-center gap-2">
              <AlertCircle className="w-4 h-4 flex-shrink-0" />
              <span>{errorMessage}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4 text-xs">
            {mode === 'register' && (
              <div>
                <label className="block font-semibold mb-1">{t('login.fullname_label', 'Full Name')}</label>
                <input
                  type="text"
                  value={name}
                  onChange={e => setName(e.target.value)}
                  placeholder={t('login.fullname_placeholder', 'Rahul Sharma')}
                  required
                  className="input-base text-xs"
                />
              </div>
            )}

            <div>
              <label className="block font-semibold mb-1">{t('login.email_label', 'Email / Patient ID')}</label>
              <div className="relative">
                <Mail className="w-4 h-4 text-[#6B8B91] absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={emailOrUsername}
                  onChange={e => setEmailOrUsername(e.target.value)}
                  placeholder={t('login.email_placeholder', 'e.g. patientA@demo.com or PATIENT_A')}
                  required
                  disabled={loading}
                  className="input-base text-xs !pl-10"
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="font-semibold">{t('login.password_label', 'Password')}</label>
                {mode === 'login' && (
                  <button
                    type="button"
                    onClick={() => {
                      setForgotEmail(emailOrUsername);
                      setForgotStep('email');
                      setShowForgotModal(true);
                    }}
                    className="text-[11px] font-bold text-[#2C6975] dark:text-[#68B2A0] hover:underline cursor-pointer"
                  >
                    Forgot Password?
                  </button>
                )}
              </div>
              <div className="relative">
                <Lock className="w-4 h-4 text-[#6B8B91] absolute left-3 top-2.5" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  placeholder={t('login.password_placeholder', '••••••••')}
                  required
                  className="input-base text-xs !pl-10 !pr-10"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-2.5 text-[#6B8B91] hover:text-[#153238] dark:hover:text-white cursor-pointer"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {mode === 'register' && (
              <div>
                <label className="block font-semibold mb-1">{t('login.role_label', 'Account Role')}</label>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setRegisterRole('patient')}
                    className={`flex-1 py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                      registerRole === 'patient'
                        ? 'bg-[#2C6975] text-white border-[#2C6975]'
                        : 'bg-[#F6FAF7] dark:bg-[#1C3337] border-[#CDE0C9] dark:border-[#244146] text-[#6B8B91]'
                    }`}
                  >
                    {t('login.role_patient', 'Patient')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setRegisterRole('doctor')}
                    className={`flex-1 py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                      registerRole === 'doctor'
                        ? 'bg-[#2C6975] text-white border-[#2C6975]'
                        : 'bg-[#F6FAF7] dark:bg-[#1C3337] border-[#CDE0C9] dark:border-[#244146] text-[#6B8B91]'
                    }`}
                  >
                    {t('login.role_doctor', 'Doctor')}
                  </button>
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="btn-primary w-full py-2.5 text-xs font-bold shadow-xs flex items-center justify-center gap-2 cursor-pointer"
            >
              {loading ? (
                <span>{t('common.loading', 'Loading...')}</span>
              ) : mode === 'login' ? (
                <>
                  <span>{t('login.btn_signin', 'Sign In to Portal')}</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              ) : (
                <span>{t('login.btn_register', 'Complete Registration')}</span>
              )}
            </button>
          </form>
        </div>
      </div>

      {/* Forgot Password OTP Modal */}
      <AnimatePresence>
        {showForgotModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0E181A]/60 backdrop-blur-xs">
            <motion.div
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.96 }}
              className="w-full max-w-md bg-white dark:bg-[#142427] border border-[#CDE0C9] dark:border-[#244146] rounded-2xl p-6 space-y-4 shadow-elevated"
            >
              <div className="flex items-center justify-between border-b border-[#E0ECDE] dark:border-[#244146] pb-3">
                <div className="flex items-center gap-2">
                  <KeyRound className="w-5 h-5 text-[#68B2A0]" />
                  <h3 className="font-bold text-sm text-[#153238] dark:text-[#F4F8F6]">Password Recovery</h3>
                </div>
                <button
                  onClick={() => setShowForgotModal(false)}
                  className="p-1 text-[#6B8B91] hover:text-[#153238] dark:hover:text-white"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {forgotError && (
                <div className="p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-600 dark:text-rose-400 text-xs font-semibold">
                  {forgotError}
                </div>
              )}

              {forgotStep === 'email' && (
                <form onSubmit={handleRequestOtp} className="space-y-3 text-xs">
                  <p className="text-[#3B5F66] dark:text-[#CDE0C9]">
                    Enter your registered email address to receive a secure 6-digit OTP code.
                  </p>
                  <div>
                    <label className="block font-semibold mb-1">Email</label>
                    <input
                      type="email"
                      value={forgotEmail}
                      onChange={e => setForgotEmail(e.target.value)}
                      required
                      placeholder="name@example.com"
                      className="input-base text-xs"
                    />
                  </div>
                  <div className="flex justify-end gap-2 pt-2">
                    <button type="submit" disabled={forgotLoading} className="btn-primary text-xs py-2 px-4 font-bold">
                      {forgotLoading ? 'Sending...' : 'Send OTP Code'}
                    </button>
                  </div>
                </form>
              )}

              {forgotStep === 'otp' && (
                <div className="space-y-3 text-xs">
                  <p className="text-[#3B5F66] dark:text-[#CDE0C9]">
                    Enter the 6-digit OTP sent to <strong>{forgotEmail}</strong>.
                  </p>
                  <div className="flex justify-between gap-1.5">
                    {otpDigits.map((digit, i) => (
                      <input
                        key={i}
                        ref={el => { otpInputRefs.current[i] = el; }}
                        type="text"
                        maxLength={1}
                        value={digit}
                        onChange={e => {
                          const val = e.target.value;
                          const newDigits = [...otpDigits];
                          newDigits[i] = val;
                          setOtpDigits(newDigits);
                          if (val && i < 5) otpInputRefs.current[i + 1]?.focus();
                        }}
                        className="w-10 h-11 text-center font-extrabold text-base bg-[#F6FAF7] dark:bg-[#1C3337] border border-[#CDE0C9] dark:border-[#244146] rounded-xl outline-none focus:border-[#68B2A0]"
                      />
                    ))}
                  </div>
                  <div className="flex justify-end gap-2 pt-2">
                    <button
                      type="button"
                      onClick={handleVerifyOtp}
                      disabled={forgotLoading || otpDigits.join('').length < 6}
                      className="btn-primary text-xs py-2 px-4 font-bold"
                    >
                      {forgotLoading ? 'Verifying...' : 'Verify OTP'}
                    </button>
                  </div>
                </div>
              )}

              {forgotStep === 'new_password' && (
                <form onSubmit={handleResetPassword} className="space-y-3 text-xs">
                  <p className="text-[#3B5F66] dark:text-[#CDE0C9]">
                    Create a new secure password for your account.
                  </p>
                  <div>
                    <label className="block font-semibold mb-1">New Password</label>
                    <input
                      type="password"
                      value={newPassword}
                      onChange={e => setNewPassword(e.target.value)}
                      placeholder="••••••••"
                      required
                      className="input-base text-xs"
                    />
                  </div>
                  <div className="flex justify-end gap-2 pt-2">
                    <button type="submit" disabled={forgotLoading} className="btn-primary text-xs py-2 px-4 font-bold">
                      {forgotLoading ? 'Saving...' : 'Reset Password'}
                    </button>
                  </div>
                </form>
              )}

              {forgotStep === 'success' && (
                <div className="text-center space-y-3 py-4 text-xs">
                  <CheckCircle2 className="w-12 h-12 text-[#68B2A0] mx-auto" />
                  <h4 className="text-base font-bold text-[#153238] dark:text-[#F4F8F6]">Password Updated!</h4>
                  <p className="text-[#6B8B91]">You can now sign in with your new credentials.</p>
                  <button
                    onClick={() => setShowForgotModal(false)}
                    className="btn-primary text-xs py-2 px-6 font-bold"
                  >
                    Back to Login
                  </button>
                </div>
              )}
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
