import axios from 'axios';
import type {
  Message, Department, Doctor, Service, Appointment, QueueStatus,
  SearchResult, AdminMetrics, NavigationPlan, AuthResponse, User,
  PatientRecord, PatientDetail, AuditLogEntry, VitalsRecord
} from '../types';

const BASE_URL = import.meta.env.VITE_API_URL || (import.meta.env.DEV ? 'http://localhost:3001' : '');

const api = axios.create({
  baseURL: BASE_URL,
  timeout: 10000,
  headers: { 'Content-Type': 'application/json' }
});

// Attach Authorization Bearer token to all requests
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('mediguide_auth_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
}, (error) => Promise.reject(error));

// Response interceptor for automatic handling of session invalidation (401)
api.interceptors.response.use(
  (response) => response,
  (error) => {
    // Only handle 401 for authenticated session requests, not login attempts
    const isLoginEndpoint = error.config?.url?.includes('/api/auth/login');
    if (error.response?.status === 401 && !isLoginEndpoint) {
      localStorage.removeItem('mediguide_auth_token');
      localStorage.removeItem('mediguide_auth_user');
      localStorage.removeItem('mediguide-auth-session');
    }
    return Promise.reject(error);
  }
);


// ─── Agent ───────────────────────────────────────────────────────────────────

export interface AgentResponse {
  sessionId: string;
  response: {
    message: string;
    navigationPlan?: NavigationPlan;
    suggestions?: string[];
    emergencyMode?: boolean;
    followUpQuestion?: string;
    intent?: string;
    richCards?: Array<{ type: string; data: Record<string, unknown> }>;
  };
  conversationLength: number;
}

export async function sendMessage(
  message: string,
  sessionId: string | null,
  accessibilityMode: string = 'standard',
  language: string = 'en'
): Promise<AgentResponse> {
  const { data } = await api.post('/api/agent/chat', { message, sessionId, accessibilityMode, language });
  return data;
}

export async function translateText(
  text: string,
  sourceLanguage: string = 'hi',
  targetLanguage: string = 'en'
): Promise<{ originalText: string; translatedText: string; sourceLanguage: string; targetLanguage: string; preservedEntities: string[] }> {
  const { data } = await api.post('/api/agent/translate', { text, sourceLanguage, targetLanguage });
  return data;
}

export async function getSession(sessionId: string) {
  const { data } = await api.get(`/api/agent/session/${sessionId}`);
  return data;
}

export async function clearSession(sessionId: string) {
  await api.delete(`/api/agent/session/${sessionId}`);
}

// ─── Hospital Data ────────────────────────────────────────────────────────────

export async function getDepartments(): Promise<{ departments: Department[]; total: number }> {
  const { data } = await api.get('/api/hospital/departments');
  return data;
}

export async function getDepartment(id: string): Promise<{ department: Department; doctors: Doctor[] }> {
  const { data } = await api.get(`/api/hospital/departments/${id}`);
  return data;
}

export async function getDoctors(): Promise<{ doctors: Doctor[]; total: number }> {
  const { data } = await api.get('/api/hospital/doctors');
  return data;
}

export async function getServices(): Promise<{ services: Service[]; total: number }> {
  const { data } = await api.get('/api/hospital/services');
  return data;
}

export async function getAppointments(): Promise<{ success?: boolean; appointments: Appointment[]; total: number }> {
  const { data } = await api.get('/api/appointments');
  return data;
}

export async function getAppointmentSlots(doctorId: string, date: string): Promise<{
  doctorId: string;
  date: string;
  totalSlots: number;
  availableSlotsCount: number;
  slots: Array<{ slot: string; available: boolean; isBooked: boolean }>;
}> {
  const { data } = await api.get('/api/appointments/slots', { params: { doctorId, date } });
  return data;
}

export async function bookAppointment(payload: {
  patientName: string;
  phone: string;
  email: string;
  problem: string;
  departmentId: string;
  doctorId: string;
  date: string;
  timeSlot: string;
}): Promise<{ success: boolean; message: string; appointment: Appointment }> {
  const { data } = await api.post('/api/appointments/book', payload);
  return data;
}

export async function cancelAppointment(id: string): Promise<{ success: boolean; message: string; appointment: Appointment }> {
  const { data } = await api.post(`/api/appointments/${id}/cancel`);
  return data;
}

export async function updateAppointmentStatus(
  id: string,
  status: 'Confirmed' | 'Pending' | 'Completed' | 'Cancelled'
): Promise<{ success: boolean; message: string; appointment: Appointment }> {
  const { data } = await api.patch(`/api/appointments/${id}/status`, { status });
  return data;
}

export async function getAppointmentDetails(id: string): Promise<{ success: boolean; appointment: Appointment }> {
  const { data } = await api.get(`/api/appointments/${id}`);
  return data;
}

export async function getQueueStatus(): Promise<QueueStatus & { note: string }> {
  const { data } = await api.get('/api/hospital/queue');
  return data;
}

export async function searchHospital(query: string): Promise<{ query: string; results: SearchResult; total: number }> {
  const { data } = await api.get('/api/hospital/search', { params: { q: query } });
  return data;
}

// ─── Admin ────────────────────────────────────────────────────────────────────

export async function getAdminMetrics(): Promise<AdminMetrics> {
  const { data } = await api.get('/api/admin/metrics');
  return data;
}

// ─── Medical Reports ──────────────────────────────────────────────────────────

export async function analyzeReportFile(payload: {
  fileName: string;
  fileType: string;
  fileDataUrl?: string;
  sampleType?: string;
}): Promise<{
  success: boolean;
  isValid: boolean;
  rejectionReason?: string;
  code?: string;
  confidenceScore?: number;
  summary?: any;
}> {
  const { data } = await api.post('/api/reports/analyze', payload);
  return data;
}

export async function shareMedicalReport(reportData: {
  patientId?: string;
  patientName?: string;
  patientAge?: number;
  patientGender?: string;
  doctorId: string;
  doctorName: string;
  doctorDepartment?: string;
  fileName: string;
  fileType?: string;
  fileSize?: string;
  fileDataUrl?: string;
  reportType?: string;
  consentGiven: boolean;
  aiSummary?: any;
  sampleType?: string;
}): Promise<{ success: boolean; message: string; report: any }> {
  const { data } = await api.post('/api/reports/share', reportData);
  return data;
}

export async function getPatientReports(patientId: string = 'DEMO_PATIENT'): Promise<{ reports: any[]; total: number }> {
  const { data } = await api.get(`/api/reports/patient/${patientId}`);
  return data;
}

export async function getDoctorReports(doctorId: string): Promise<{ reports: any[]; total: number }> {
  const { data } = await api.get(`/api/reports/doctor/${doctorId}`);
  return data;
}

export async function getAllReports(): Promise<{ reports: any[]; total: number }> {
  const { data } = await api.get('/api/reports/all');
  return data;
}

export async function markReportAsViewed(reportId: string): Promise<{ success: boolean; report: any }> {
  const { data } = await api.patch(`/api/reports/${reportId}/view`);
  return data;
}

export async function sendDoctorResponse(
  reportId: string,
  payload: { responseText: string; doctorName?: string; recommendations?: string[] }
): Promise<{ success: boolean; message: string; report: any }> {
  const { data } = await api.post(`/api/reports/${reportId}/respond`, payload);
  return data;
}

export async function getReportDetails(reportId: string): Promise<{ report: any }> {
  const { data } = await api.get(`/api/reports/${reportId}`);
  return data;
}

export async function fetchReportBlobUrl(reportId: string, fallbackDataUrl?: string): Promise<string | null> {
  if (fallbackDataUrl && (fallbackDataUrl.startsWith('data:') || fallbackDataUrl.startsWith('https://') || fallbackDataUrl.startsWith('http://'))) {
    return fallbackDataUrl;
  }
  const { data } = await api.get(`/api/reports/${reportId}/download`, { responseType: 'blob' });
  return URL.createObjectURL(data);
}

export async function downloadReportFile(reportId: string, fileName: string, fallbackDataUrl?: string): Promise<void> {
  const blobUrl = await fetchReportBlobUrl(reportId, fallbackDataUrl);
  if (!blobUrl) throw new Error('Report file unavailable');
  const link = document.createElement('a');
  link.href = blobUrl;
  link.download = fileName || `report_${reportId}`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  if (blobUrl.startsWith('blob:')) {
    setTimeout(() => URL.revokeObjectURL(blobUrl), 1500);
  }
}

// ─── Authentication & RBAC ───────────────────────────────────────────────────

export async function loginUser(credentials: { email: string; password: string; role?: string }): Promise<AuthResponse> {
  const { data } = await api.post('/api/auth/login', credentials);
  if (data.token) {
    localStorage.setItem('mediguide_auth_token', data.token);
    localStorage.setItem('mediguide_auth_user', JSON.stringify(data.user));
  }
  return data;
}

export async function registerUser(userData: {
  name: string;
  email: string;
  password: string;
  role?: string;
  age?: number;
  gender?: string;
  phone?: string;
  department?: string;
}): Promise<AuthResponse> {
  const { data } = await api.post('/api/auth/register', userData);
  if (data.token) {
    localStorage.setItem('mediguide_auth_token', data.token);
    localStorage.setItem('mediguide_auth_user', JSON.stringify(data.user));
  }
  return data;
}

export async function getCurrentUserProfile(): Promise<{ user: User }> {
  const { data } = await api.get('/api/auth/me');
  return data;
}

export async function getUsersList(): Promise<{ users: User[]; total: number }> {
  const { data } = await api.get('/api/auth/users');
  return data;
}

export async function updateUserRole(userId: string, role: string): Promise<{ success: boolean; user: User; message?: string }> {
  const { data } = await api.patch(`/api/auth/users/${userId}/role`, { role });
  return data;
}

export async function requestPasswordResetOtp(email: string): Promise<{ success: boolean; message: string }> {
  const { data } = await api.post('/api/auth/forgot-password', { email });
  return data;
}

export async function verifyPasswordResetOtp(email: string, otp: string): Promise<{ success: boolean; resetToken: string; message: string }> {
  const { data } = await api.post('/api/auth/verify-otp', { email, otp });
  return data;
}

export async function resetPassword(payload: { resetToken: string; email: string; newPassword: string; confirmPassword?: string }): Promise<{ success: boolean; message: string }> {
  const { data } = await api.post('/api/auth/reset-password', payload);
  return data;
}

export function logoutUserSession(): void {
  const token = localStorage.getItem('mediguide_auth_token');
  if (token) {
    api.post('/api/auth/logout', {}, {
      headers: { Authorization: `Bearer ${token}` }
    }).catch(() => {});
  }
  localStorage.removeItem('mediguide_auth_token');
  localStorage.removeItem('mediguide_auth_user');
  localStorage.removeItem('mediguide-auth-session');
}

// ─── Patient Journey & Check-In ───────────────────────────────────────────────

export async function getPatientJourney(patientId?: string): Promise<{ success: boolean; journey: any }> {
  const { data } = await api.get('/api/journey', { params: { patientId } });
  return data;
}

export async function checkInJourneyStep(stepId: string, patientId?: string): Promise<{ success: boolean; message: string; checkedInAt: string; journey: any }> {
  const { data } = await api.post('/api/journey/checkin', { stepId, patientId });
  return data;
}

export async function updateJourneyStepStatus(stepId: string, status: string, patientId?: string): Promise<{ success: boolean; message: string; journey: any }> {
  const { data } = await api.post(`/api/journey/step/${stepId}`, { status, patientId });
  return data;
}

export async function bindAppointmentToJourney(appointment: any, patientId?: string): Promise<{ success: boolean; message: string; journey: any }> {
  const { data } = await api.post('/api/journey/bind-appointment', { appointment, patientId });
  return data;
}

export async function resetPatientJourney(patientId?: string): Promise<{ success: boolean; message: string; journey: any }> {
  const { data } = await api.post('/api/journey/reset', { patientId });
  return data;
}

// ─── Patient Management (Admin & Doctor) ─────────────────────────────────────

export async function getPatients(params?: { q?: string; department?: string }): Promise<{
  success: boolean;
  total: number;
  patients: PatientRecord[];
}> {
  const { data } = await api.get('/api/patients', { params });
  return data;
}

export async function getPatientById(id: string): Promise<{
  success: boolean;
  patient: PatientDetail;
}> {
  const { data } = await api.get(`/api/patients/${id}`);
  return data;
}

export async function createPatient(payload: {
  name: string;
  dateOfBirth: string;
  gender: string;
  phone: string;
  email?: string;
  address?: string;
  emergencyContactName?: string;
  emergencyContactPhone?: string;
  bloodGroup?: string;
  allergies?: string[];
  existingConditions?: string[];
  department?: string;
}): Promise<{
  success: boolean;
  message: string;
  patient: PatientRecord;
}> {
  const { data } = await api.post('/api/patients', payload);
  return data;
}

export async function updatePatient(
  id: string,
  payload: Partial<PatientRecord>
): Promise<{
  success: boolean;
  message: string;
  patient: PatientRecord;
}> {
  const { data } = await api.patch(`/api/patients/${id}`, payload);
  return data;
}

export async function getPatientVitals(id: string): Promise<{
  success: boolean;
  patientId: string;
  patientName: string;
  age: number;
  latestVitals: VitalsRecord | null;
  history: VitalsRecord[];
  disclaimer: string;
}> {
  const { data } = await api.get(`/api/patients/${id}/vitals`);
  return data;
}

export async function recordPatientVitals(
  id: string,
  payload: {
    height_cm: number;
    weight_kg: number;
    blood_pressure_systolic?: number;
    blood_pressure_diastolic?: number;
    heart_rate?: number;
    temperature?: number;
    spo2?: number;
    notes?: string;
  }
): Promise<{
  success: boolean;
  message: string;
  vitals: VitalsRecord;
  disclaimer: string;
}> {
  const { data } = await api.post(`/api/patients/${id}/vitals`, payload);
  return data;
}

export async function getPatientAuditLogs(id: string): Promise<{
  success: boolean;
  patientId: string;
  total: number;
  logs: AuditLogEntry[];
}> {
  const { data } = await api.get(`/api/patients/${id}/audit`);
  return data;
}

// ─── Queue Management ─────────────────────────────────────────────────────────

export async function checkInQueue(payload: {
  appointmentId?: string;
  patientId?: string;
  patientName?: string;
  patientAge?: number;
  patientGender?: string;
  patientPhone?: string;
  doctorId: string;
  doctorName?: string;
  departmentId: string;
  departmentName?: string;
  roomNumber?: string;
  floor?: number;
  counter?: string;
  notes?: string;
}): Promise<{
  success: boolean;
  message: string;
  entry: any;
}> {
  const { data } = await api.post('/api/queue/checkin', payload);
  return data;
}

export async function getMyQueue(): Promise<{
  success: boolean;
  patientId: string;
  activeEntry: any | null;
  history: any[];
}> {
  const { data } = await api.get('/api/queue/my');
  return data;
}

export async function getDoctorLiveQueue(doctorId: string, date?: string): Promise<{
  success: boolean;
  doctorId: string;
  date: string;
  availability: any;
  currentlyServing: any | null;
  waitingPatients: any[];
  waitingCount: number;
  completedCount: number;
  skippedCount: number;
  allEntries: any[];
}> {
  const { data } = await api.get(`/api/queue/doctor/${doctorId}${date ? `?date=${date}` : ''}`);
  return data;
}

export async function callNextPatient(doctorId?: string): Promise<{
  success: boolean;
  message: string;
  entry: any;
}> {
  const { data } = await api.post('/api/queue/doctor/call-next', { doctorId });
  return data;
}

export async function updateQueueStatus(entryId: string, status: string): Promise<{
  success: boolean;
  message: string;
  entry: any;
}> {
  const { data } = await api.post(`/api/queue/entry/${entryId}/status`, { status });
  return data;
}

export async function updateQueuePriority(entryId: string, priority: string): Promise<{
  success: boolean;
  message: string;
  entry: any;
}> {
  const { data } = await api.post(`/api/queue/entry/${entryId}/priority`, { priority });
  return data;
}

export async function updateDoctorAvailability(status: string, doctorId?: string): Promise<{
  success: boolean;
  message: string;
  availability: any;
}> {
  const { data } = await api.post('/api/queue/doctor/status', { status, doctorId });
  return data;
}

export async function getDepartmentQueue(departmentId: string): Promise<{
  success: boolean;
  overview: any;
}> {
  const { data } = await api.get(`/api/queue/department/${departmentId}`);
  return data;
}

export async function getAdminQueueOverview(): Promise<{
  success: boolean;
  date: string;
  summary: {
    totalWaiting: number;
    totalInConsultation: number;
    totalCompleted: number;
    totalSkippedNoShow: number;
    activeDoctorsCount: number;
    avgConsultationDuration: number;
  };
  departments: any[];
  doctors: any[];
  recentActivity: any[];
}> {
  const { data } = await api.get('/api/queue/admin/overview');
  return data;
}

// ─── Admin Operations, CRUD & System Health ─────────────────────────────────

export async function updateUserStatus(userId: string, status: 'active' | 'suspended' | 'inactive'): Promise<{ success: boolean; user: any; message: string }> {
  const { data } = await api.patch(`/api/auth/users/${userId}/status`, { status });
  return data;
}

export async function getAdminAuditLogs(params?: { limit?: number; offset?: number; action?: string }): Promise<{
  success: boolean;
  total: number;
  logs: AuditLogEntry[];
}> {
  const { data } = await api.get('/api/admin/audit-logs', { params });
  return data;
}

export async function getAdminSystemHealth(): Promise<{
  status: string;
  database: { ok: boolean; latencyMs: number; error?: string };
  aiMode: string;
  uptimeSeconds: number;
  memoryUsageMB: number;
  nodeVersion: string;
  environment: string;
  timestamp: string;
}> {
  const { data } = await api.get('/api/admin/system-health');
  return data;
}

export async function createDepartment(payload: {
  name: string;
  shortName?: string;
  floor?: number;
  building?: string;
  wing?: string;
  room?: string;
  counter?: string;
  description?: string;
  openingTime?: string;
  closingTime?: string;
  is24x7?: boolean;
  phone?: string;
}): Promise<{ success: boolean; department: Department }> {
  const { data } = await api.post('/api/admin/departments', payload);
  return data;
}

export async function deleteDepartment(id: string): Promise<{ success: boolean; message: string }> {
  const { data } = await api.delete(`/api/admin/departments/${id}`);
  return data;
}

export async function createHospitalService(payload: {
  name: string;
  department: string;
  category?: string;
  floor?: number;
  room?: string;
  cost?: string;
  hours?: string;
  description?: string;
}): Promise<{ success: boolean; service: Service }> {
  const { data } = await api.post('/api/admin/services', payload);
  return data;
}

export async function deleteHospitalService(id: string): Promise<{ success: boolean; message: string }> {
  const { data } = await api.delete(`/api/admin/services/${id}`);
  return data;
}

export async function createDoctorProfile(payload: {
  name: string;
  department: string;
  title?: string;
  specialization?: string;
  qualifications?: string;
  experience?: number;
  floor?: number;
  room?: string;
  consultationFee?: number;
}): Promise<{ success: boolean; doctor: Doctor }> {
  const { data } = await api.post('/api/admin/doctors', payload);
  return data;
}

export async function updateDoctorSchedule(
  doctorId: string,
  payload: { availableDays?: string[]; slots?: string[] }
): Promise<{ success: boolean; doctor: Doctor }> {
  const { data } = await api.patch(`/api/hospital/doctors/${doctorId}/schedule`, payload);
  return data;
}

export default api;






