// Core TypeScript types for MediGuide AI

export interface Department {
  id: string;
  name: string;
  shortName: string;
  floor: number;
  building: string;
  wing: string;
  room: string;
  counter: string;
  description: string;
  hours: { weekdays: string; weekends: string };
  openingTime?: string;
  closingTime?: string;
  weekendOpeningTime?: string | null;
  weekendClosingTime?: string | null;
  is24x7?: boolean;
  phone: string;
  services: string[];
  appointmentRequired: boolean;
  emergencyAvailable: boolean;
  accessibilityFeatures: string[];
  nearestElevator: string;
  nearestStairs: string;
  walkFromMain: string;
  color: string;
}

export interface Doctor {
  id: string;
  name: string;
  title: string;
  department: string;
  specialization: string;
  qualifications: string;
  experience: number;
  floor: number;
  room: string;
  availableDays: string[];
  slots: string[];
  consultationFee: number;
  rating: number;
  totalPatients: number;
}

export interface Service {
  id: string;
  name: string;
  aliases: string[];
  category: string;
  department: string;
  floor: number;
  building: string;
  room: string;
  counter: string;
  hours: string;
  appointmentRequired: boolean;
  walkIn: boolean;
  estimatedWaitTime: number;
  estimatedTestTime: number;
  resultsIn: string;
  requiredDocuments: string[];
  optionalDocuments: string[];
  preparation: string;
  cost: string;
  description: string;
}

export interface Appointment {
  id: string;
  patientId: string;
  patientName?: string;
  phone?: string;
  email?: string;
  problem?: string;
  doctorId: string;
  doctorName: string;
  department: string;
  departmentName: string;
  date: string;
  displayDate?: string;
  timeSlot?: string;
  time: string;
  type: string;
  status: 'Confirmed' | 'Pending' | 'Completed' | 'Cancelled' | string;
  floor: number;
  room: string;
  counter: string;
  notes?: string;
  tokenNumber: string | number;
  estimatedDelay: number;
  createdAt?: string;
}

export type QueueEntryStatus =
  | 'WAITING'
  | 'CALLED'
  | 'IN_CONSULTATION'
  | 'COMPLETED'
  | 'SKIPPED'
  | 'CANCELLED'
  | 'NO_SHOW';

export type QueuePriority = 'NORMAL' | 'PRIORITY' | 'EMERGENCY';
export type DoctorStatus = 'AVAILABLE' | 'WITH_PATIENT' | 'ON_BREAK' | 'OFFLINE';

export interface QueueEntry {
  id: string;
  tokenNumber: string;
  tokenSeq: number;
  patientId: string;
  patientName: string;
  patientAge?: number;
  patientGender?: string;
  patientPhone?: string;
  appointmentId?: string;
  doctorId: string;
  doctorName: string;
  departmentId: string;
  departmentName: string;
  roomNumber: string;
  floor: number;
  counter?: string;
  queueDate: string;
  status: QueueEntryStatus;
  priority: QueuePriority;
  checkedInAt: string;
  calledAt?: string;
  consultationStartedAt?: string;
  completedAt?: string;
  createdAt: string;
  updatedAt: string;
  notes?: string;
  estimatedWaitMinutes?: number;
  peopleAhead?: number;
}

export interface DoctorAvailabilityRecord {
  doctorId: string;
  doctorName: string;
  departmentId: string;
  departmentName: string;
  roomNumber: string;
  floor: number;
  status: DoctorStatus;
  currentQueueEntryId?: string | null;
  currentTokenNumber?: string | null;
  currentPatientName?: string | null;
  avgConsultationMinutes: number;
  updatedAt: string;
  activeQueueCount?: number;
}

export interface NavigationStep {
  stepNumber: number;
  location: string;
  instruction: string;
  type: 'entrance' | 'walk' | 'elevator' | 'stairs' | 'counter' | 'destination' | 'emergency';
  floor?: number;
  building?: string;
  estimatedTime: number;
  icon?: string;
  completed?: boolean;
}

export interface NavigationPlan {
  destination: string;
  destinationDetail: string;
  floor: number;
  building: string;
  room: string;
  counter: string;
  steps: NavigationStep[];
  totalWalkTime: number;
  queueWaitTime: number;
  totalEstimatedTime: number;
  requiredDocuments: string[];
  optionalDocuments: string[];
  appointmentRequired: boolean;
  emergencyRoute: boolean;
  accessibilityMode: string;
  tips: string[];
}

export interface Message {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
  navigationPlan?: NavigationPlan;
  suggestions?: string[];
  emergencyMode?: boolean;
  richCards?: RichCard[];
  isLoading?: boolean;
}

export interface RichCard {
  type: 'appointment' | 'queue' | 'doctor' | 'service' | 'department';
  data: Record<string, unknown>;
}

export interface JourneyStep {
  id: string;
  title: string;
  category?: 'registration' | 'department_checkin' | 'consultation' | 'diagnostic' | 'pharmacy' | 'billing' | string;
  description: string;
  status: 'completed' | 'current' | 'upcoming' | 'skipped' | 'in_progress';
  location?: string;
  floor?: number;
  building?: string;
  wing?: string;
  room?: string;
  counter?: string;
  estimatedWalkMinutes?: number;
  distanceMeters?: number;
  estimatedTime?: number;
  completedAt?: string;
  checkedInAt?: string;
  canCheckIn?: boolean;
}

export interface PatientJourneyData {
  patientId: string;
  patientName: string;
  appointmentId?: string;
  doctorName?: string;
  doctorId?: string;
  departmentName?: string;
  departmentId?: string;
  appointmentDate?: string;
  appointmentTime?: string;
  tokenNumber?: number | string;
  room?: string;
  floor?: number;
  currentStepIndex: number;
  steps: JourneyStep[];
  updatedAt: string;
}

export interface QueueStatus {
  departments: Record<string, {
    currentWait: number;
    peopleInQueue: number;
    status: string;
    countersOpen: number;
  }>;
  services: Record<string, {
    currentWait: number;
    slotsToday: number;
    nextAvailable: string;
  }>;
  lastUpdated: string;
}

export type AccessibilityMode = 'standard' | 'wheelchair' | 'elderly' | 'child' | 'limited_mobility';

export interface SearchResult {
  departments: Department[];
  doctors: Doctor[];
  services: Service[];
}

export interface AdminMetrics {
  overview: {
    totalNavigationRequests: number;
    totalRequestsToday: number;
    avgResponseTime: number;
    navigationCompletionRate: number;
    emergencyRequests: number;
    activeSessionsNow: number;
  };
  departmentRequests: Array<{ department: string; requests: number; percentage: number }>;
  intentBreakdown: Array<{ intent: string; count: number; color: string }>;
  hourlyTraffic: Array<{ hour: string; requests: number }>;
  waitTimes: Array<{ department: string; avgWait: number; trend: string }>;
  frequentQuestions: Array<{ question: string; count: number }>;
  insights: Array<{ id: number; type: string; icon: string; title: string; message: string; priority: string }>;
  weeklyTrend: Array<{ day: string; requests: number }>;
}

export interface ReportFinding {
  parameter: string;
  value: string;
  referenceRange: string;
  status: 'normal' | 'high' | 'low' | 'abnormal';
  note?: string;
}

export interface ReportAISummary {
  documentType: string;
  extractedDate?: string;
  keyFindings: ReportFinding[];
  summaryText: string;
  hasAbnormalities: boolean;
  disclaimer: string;
  confidenceScore?: number;
  labName?: string;
  reportDate?: string;
}

export interface MedicalReport {
  id: string;
  patientId: string;
  patientName: string;
  patientAge?: number;
  patientGender?: string;
  doctorId: string;
  doctorName: string;
  doctorDepartment: string;
  fileName: string;
  fileType: string;
  fileSize: string;
  fileDataUrl: string;
  reportType: string;
  reportDate: string;
  uploadTimestamp: string;
  sharedTimestamp: string;
  status: 'new' | 'viewed' | 'reviewed';
  viewedAt?: string;
  doctorResponse?: string;
  doctorRespondedAt?: string;
  doctorRespondedBy?: string;
  recommendations?: string[];
  consentGiven: boolean;
  aiSummary?: ReportAISummary;
}

export type UserRole = 'patient' | 'doctor' | 'admin';

export interface User {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  patientId?: string;
  doctorId?: string;
  department?: string;
  status?: 'active' | 'suspended' | 'inactive';
  age?: number;
  gender?: string;
  phone?: string;
  preferred_language?: string;
}

export interface VitalsRecord {
  id: string;
  patientId: string;
  legacyPatientId?: string;
  height_cm: number;
  weight_kg: number;
  bmi: number;
  bmi_category: string;
  is_pediatric?: boolean;
  blood_pressure_systolic: number;
  blood_pressure_diastolic: number;
  heart_rate: number;
  temperature: number;
  spo2: number;
  recorded_by: string;
  recorded_by_name: string;
  recorded_at: string;
  notes?: string;
}

export interface PatientRecord {
  id: string;
  patientId: string;
  legacyPatientId?: string;
  name: string;
  dateOfBirth: string;
  age: number;
  gender: string;
  phone: string;
  email?: string;
  address?: string;
  emergencyContactName?: string;
  emergencyContactPhone?: string;
  bloodGroup?: string;
  allergies?: string[];
  existingConditions?: string[];
  department: string;
  status: 'active' | 'inactive' | 'discharged';
  createdAt: string;
  updatedAt?: string;
  latestVitals?: {
    height_cm: number;
    weight_kg: number;
    bmi: number;
    bmi_category: string;
    blood_pressure: string;
    recorded_at: string;
  } | null;
}

export interface PatientDetail extends PatientRecord {
  appointments: Appointment[];
  reports: MedicalReport[];
  vitals?: VitalsRecord | null;
  vitalsHistory?: VitalsRecord[];
}

export interface AuditLogEntry {
  id: string;
  userId: string;
  userName: string;
  userRole: string;
  action: string;
  patientId: string;
  details: string;
  timestamp: string;
}

export interface AuthResponse {
  success: boolean;
  token: string;
  user: User;
  redirectUrl: string;
  message: string;
}
