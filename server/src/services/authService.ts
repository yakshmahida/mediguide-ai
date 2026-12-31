import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import { v4 as uuidv4 } from 'uuid';
import prisma from '../lib/prisma';

export type UserRole = 'patient' | 'doctor' | 'admin';

export interface UserRecord {
  id: string;
  name: string;
  email: string;
  username: string;
  password?: string;
  role: UserRole;
  patientId?: string;
  doctorId?: string;
  department?: string;
  room?: string;
  status: 'active' | 'suspended' | 'inactive';
  age?: number;
  gender?: string;
  phone?: string;
  preferred_language?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface AuthSessionUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  patientId?: string;
  doctorId?: string;
  department?: string;
}

function mapDbUser(u: any): UserRecord {
  return {
    id: u.id,
    name: u.name,
    email: u.email,
    username: u.username,
    password: u.password,
    role: u.role as UserRole,
    patientId: u.patientId ?? undefined,
    doctorId: u.doctorId ?? undefined,
    department: u.department ?? undefined,
    room: u.room ?? undefined,
    status: (u.status || 'active') as 'active' | 'suspended' | 'inactive',
    age: u.age ?? undefined,
    gender: u.gender ?? undefined,
    phone: u.phone ?? undefined,
    preferred_language: u.preferred_language ?? 'en',
    createdAt: u.created_at ? new Date(u.created_at).toISOString() : undefined,
    updatedAt: u.updated_at ? new Date(u.updated_at).toISOString() : undefined,
  };
}

// ─── Failed Login Tracker & Lockout ──────────────────────────────────────────
interface LockoutEntry {
  count: number;
  lockUntil: number;
  lastAttemptAt: number;
}

const failedLoginTracker = new Map<string, LockoutEntry>();
const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_DURATION_MS = 15 * 60 * 1000; // 15 minutes
const ATTEMPT_WINDOW_MS = 15 * 60 * 1000; // 15 minutes rolling observation window

export function getCanonicalLockoutKey(identifier: string, user?: UserRecord | null): string {
  if (user?.id) return `user:${user.id}`;
  if (user?.email) return `email:${user.email.toLowerCase()}`;
  return `raw:${identifier.trim().toLowerCase()}`;
}

export function checkAccountLockout(canonicalKey: string): { isLocked: boolean; waitMinutes: number } {
  const now = Date.now();
  const entry = failedLoginTracker.get(canonicalKey);
  if (entry) {
    if (entry.lockUntil > now) {
      const waitMinutes = Math.ceil((entry.lockUntil - now) / 60000);
      return { isLocked: true, waitMinutes };
    }
    if (entry.lockUntil > 0 && entry.lockUntil <= now) {
      failedLoginTracker.delete(canonicalKey);
    }
  }
  return { isLocked: false, waitMinutes: 0 };
}

export function recordFailedLogin(canonicalKey: string, rawIdentifier?: string): { attempts: number; remaining: number; isLocked: boolean } {
  const now = Date.now();
  const entry = failedLoginTracker.get(canonicalKey);

  let prevCount = entry?.count || 0;
  if (entry && entry.lastAttemptAt && (now - entry.lastAttemptAt > ATTEMPT_WINDOW_MS) && (!entry.lockUntil || entry.lockUntil <= now)) {
    prevCount = 0;
  }

  const attempts = prevCount + 1;
  const isLocked = attempts >= MAX_FAILED_ATTEMPTS;
  const lockUntil = isLocked ? now + LOCKOUT_DURATION_MS : 0;

  const newEntry: LockoutEntry = { count: attempts, lockUntil, lastAttemptAt: now };
  failedLoginTracker.set(canonicalKey, newEntry);

  if (rawIdentifier) {
    failedLoginTracker.set(`raw:${rawIdentifier.trim().toLowerCase()}`, newEntry);
  }

  const remaining = Math.max(0, MAX_FAILED_ATTEMPTS - attempts);
  return { attempts, remaining, isLocked };
}

export function resetFailedLogins(user?: UserRecord | null, rawIdentifier?: string) {
  if (user) {
    failedLoginTracker.delete(`user:${user.id}`);
    if (user.email) {
      failedLoginTracker.delete(`email:${user.email.toLowerCase()}`);
      failedLoginTracker.delete(`raw:${user.email.toLowerCase()}`);
    }
    if (user.username) failedLoginTracker.delete(`raw:${user.username.toLowerCase()}`);
    if (user.patientId) failedLoginTracker.delete(`raw:${user.patientId.toLowerCase()}`);
    if (user.doctorId) failedLoginTracker.delete(`raw:${user.doctorId.toLowerCase()}`);
  }
  if (rawIdentifier) {
    failedLoginTracker.delete(`raw:${rawIdentifier.trim().toLowerCase()}`);
  }
}

// ─── User Resolution & Canonical Lookup (PostgreSQL) ─────────────────────────
export async function findUserByIdentifier(rawIdentifier: string): Promise<UserRecord | null> {
  if (!rawIdentifier || typeof rawIdentifier !== 'string') return null;
  const clean = rawIdentifier.trim();
  if (!clean) return null;

  const found = await prisma.users.findFirst({
    where: {
      OR: [
        { email: { equals: clean, mode: 'insensitive' } },
        { username: { equals: clean, mode: 'insensitive' } },
        { patientId: { equals: clean, mode: 'insensitive' } },
        { doctorId: { equals: clean, mode: 'insensitive' } },
        { id: { equals: clean, mode: 'insensitive' } },
      ],
    },
  });

  return found ? mapDbUser(found) : null;
}

export async function findUserById(id: string): Promise<UserRecord | null> {
  if (!id) return null;
  const found = await prisma.users.findUnique({ where: { id } });
  return found ? mapDbUser(found) : null;
}

export async function getAllUsers(): Promise<UserRecord[]> {
  const rows = await prisma.users.findMany({
    orderBy: { created_at: 'desc' },
  });
  return rows.map(mapDbUser);
}

// ─── Password Verification & Safe Upgrades ───────────────────────────────────
export async function verifyUserPassword(user: UserRecord, candidatePassword: string): Promise<boolean> {
  if (!user.password || typeof candidatePassword !== 'string') return false;

  const candidate = candidatePassword;
  const trimmed = candidatePassword.trim();

  if (/^\$2[abxy]\$/.test(user.password)) {
    let isMatch = await bcrypt.compare(candidate, user.password);
    if (!isMatch && trimmed !== candidate && trimmed.length >= 8) {
      isMatch = await bcrypt.compare(trimmed, user.password);
    }
    return isMatch;
  }

  // Legacy plaintext upgrade path
  if (user.password === candidate || user.password === trimmed) {
    const salt = await bcrypt.genSalt(10);
    const hashed = await bcrypt.hash(trimmed, salt);
    await prisma.users.update({
      where: { id: user.id },
      data: { password: hashed, updated_at: new Date() },
    });
    return true;
  }

  return false;
}

// ─── User Creation & Password Hashing (PostgreSQL) ───────────────────────────
export async function createUser(data: {
  name: string;
  email: string;
  username?: string;
  password: string;
  role: UserRole;
  patientId?: string;
  doctorId?: string;
  department?: string;
  room?: string;
  age?: number;
  gender?: string;
  phone?: string;
}): Promise<UserRecord> {
  const cleanEmail = data.email.trim().toLowerCase();
  const cleanUsername = (data.username || data.email.split('@')[0]).trim().toLowerCase();

  const existing = await prisma.users.findFirst({
    where: {
      OR: [
        { email: { equals: cleanEmail, mode: 'insensitive' } },
        { username: { equals: cleanUsername, mode: 'insensitive' } },
      ],
    },
    select: { id: true },
  });

  if (existing) {
    throw new Error('An account with this email or username already exists');
  }

  const salt = await bcrypt.genSalt(10);
  const hashedPassword = await bcrypt.hash(data.password, salt);

  const newId = `usr_${data.role}_${uuidv4().slice(0, 8)}`;
  const patientId = data.role === 'patient'
    ? (data.patientId || `PATIENT_${uuidv4().slice(0, 6).toUpperCase()}`)
    : null;

  // Only link doctorId if it exists in the doctors table (FK integrity)
  let verifiedDoctorId: string | null = null;
  if (data.role === 'doctor') {
    const candidateDocId = data.doctorId || `dr_${data.name.toLowerCase().replace(/[^a-z0-9]/g, '_')}`;
    const docExists = await prisma.doctors.findUnique({ where: { id: candidateDocId }, select: { id: true } });
    verifiedDoctorId = docExists ? docExists.id : null;
  }

  const now = new Date();
  const created = await prisma.users.create({
    data: {
      id: newId,
      name: data.name.trim(),
      email: cleanEmail,
      username: cleanUsername,
      password: hashedPassword,
      role: data.role,
      patientId,
      doctorId: verifiedDoctorId,
      department: data.department || (data.role === 'doctor' ? 'General Medicine' : null),
      room: data.room || (data.role === 'doctor' ? '101' : null),
      status: 'active',
      age: data.age ?? 30,
      gender: data.gender || 'Other',
      phone: data.phone || '+91 98765 00000',
      preferred_language: 'en',
      created_at: now,
      updated_at: now,
    },
  });

  // Automatically create matching patient record for newly registered patients
  if (data.role === 'patient' && patientId) {
    const existingPat = await prisma.patients.findUnique({
      where: { patientId },
      select: { id: true },
    });
    if (!existingPat) {
      const birthYear = new Date().getFullYear() - (data.age ?? 30);
      await prisma.patients.create({
        data: {
          id: `pat_${uuidv4().slice(0, 8)}`,
          patientId,
          legacyPatientId: patientId,
          name: data.name.trim(),
          email: cleanEmail,
          dateOfBirth: `${birthYear}-01-01`,
          age: data.age ?? 30,
          gender: data.gender || 'Other',
          phone: data.phone || '+91 98765 00000',
          department: 'General Medicine',
          status: 'Active',
          createdAt: now,
          updatedAt: now,
        },
      }).catch((err) => {
        console.warn('Patient profile auto-creation skipped:', err?.message);
      });
    }
  }

  return mapDbUser(created);
}

export async function updateUserPassword(userId: string, newPassword: string): Promise<boolean> {
  const user = await prisma.users.findUnique({ where: { id: userId }, select: { id: true } });
  if (!user) return false;

  const salt = await bcrypt.genSalt(10);
  const hashed = await bcrypt.hash(newPassword, salt);
  await prisma.users.update({
    where: { id: userId },
    data: { password: hashed, updated_at: new Date() },
  });
  return true;
}

export async function updateUserRole(userId: string, role: UserRole): Promise<UserRecord | null> {
  const user = await prisma.users.findUnique({ where: { id: userId }, select: { id: true } });
  if (!user) return null;

  const updated = await prisma.users.update({
    where: { id: userId },
    data: { role, updated_at: new Date() },
  });
  return mapDbUser(updated);
}

export async function updateUserStatus(userId: string, status: 'active' | 'suspended' | 'inactive'): Promise<UserRecord | null> {
  const user = await prisma.users.findUnique({ where: { id: userId }, select: { id: true } });
  if (!user) return null;

  const updated = await prisma.users.update({
    where: { id: userId },
    data: { status, updated_at: new Date() },
  });
  return mapDbUser(updated);
}

export async function updateUserLanguage(userId: string, language: string): Promise<boolean> {
  const user = await prisma.users.findUnique({ where: { id: userId }, select: { id: true } });
  if (!user) return false;

  await prisma.users.update({
    where: { id: userId },
    data: { preferred_language: language.toLowerCase(), updated_at: new Date() },
  });
  return true;
}

// ─── Single-Use OTP & Password Recovery Management ────────────────────────────
interface OtpRecord {
  email: string;
  otpHash: string;
  expiresAt: number;
  attempts: number;
  used: boolean;
  createdAt: number;
}

interface ResetTokenRecord {
  token: string;
  email: string;
  expiresAt: number;
  used: boolean;
}

const otpStore = new Map<string, OtpRecord>();
const resetTokenStore = new Map<string, ResetTokenRecord>();
const otpRateLimitStore = new Map<string, number[]>();

function hashOtp(otp: string): string {
  return crypto.createHash('sha256').update(otp.trim()).digest('hex');
}

export function checkOtpRateLimit(email: string): { allowed: boolean; error?: string } {
  const cleanEmail = email.trim().toLowerCase();
  const now = Date.now();
  const timestamps = otpRateLimitStore.get(cleanEmail) || [];
  const recentTimestamps = timestamps.filter(t => now - t < 10 * 60 * 1000);

  if (recentTimestamps.length >= 3) {
    return { allowed: false, error: 'Too many verification code requests. Please wait 10 minutes before requesting again.' };
  }

  if (recentTimestamps.length > 0 && now - recentTimestamps[recentTimestamps.length - 1] < 45 * 1000) {
    return { allowed: false, error: 'Please wait at least 45 seconds before requesting another code.' };
  }

  recentTimestamps.push(now);
  otpRateLimitStore.set(cleanEmail, recentTimestamps);
  return { allowed: true };
}

export function revertOtpRateLimit(email: string) {
  const cleanEmail = email.trim().toLowerCase();
  const timestamps = otpRateLimitStore.get(cleanEmail) || [];
  timestamps.pop();
  otpRateLimitStore.set(cleanEmail, timestamps);
}

export function generateAndStoreOtp(email: string): string {
  const cleanEmail = email.trim().toLowerCase();
  const rawOtp = crypto.randomInt(100000, 999999).toString();
  const otpHash = hashOtp(rawOtp);
  const now = Date.now();

  otpStore.set(cleanEmail, {
    email: cleanEmail,
    otpHash,
    expiresAt: now + 10 * 60 * 1000,
    attempts: 0,
    used: false,
    createdAt: now,
  });

  return rawOtp;
}

export function verifyOtpAndIssueResetToken(email: string, otp: string): { success: boolean; resetToken?: string; error?: string; attemptsRemaining?: number } {
  const cleanEmail = email.trim().toLowerCase();
  const record = otpStore.get(cleanEmail);
  const now = Date.now();

  if (!record) {
    return { success: false, error: 'No verification code was requested for this email or it has expired.' };
  }
  if (record.used) {
    return { success: false, error: 'This verification code has already been used. Please request a new one.' };
  }
  if (now > record.expiresAt) {
    otpStore.delete(cleanEmail);
    return { success: false, error: 'Verification code has expired (valid for 10 minutes). Please request a new code.' };
  }
  if (record.attempts >= 4) {
    otpStore.delete(cleanEmail);
    return { success: false, error: 'Too many incorrect attempts. For security, please request a new verification code.' };
  }

  const candidateHash = hashOtp(otp);
  if (candidateHash !== record.otpHash) {
    record.attempts += 1;
    const remaining = 4 - record.attempts;
    return { success: false, error: `Invalid verification code. ${remaining > 0 ? `${remaining} attempts remaining.` : 'Code invalidated.'}`, attemptsRemaining: remaining };
  }

  record.used = true;
  const resetToken = crypto.randomBytes(32).toString('hex');
  resetTokenStore.set(resetToken, {
    token: resetToken,
    email: cleanEmail,
    expiresAt: now + 10 * 60 * 1000,
    used: false,
  });

  return { success: true, resetToken };
}

export function validateResetToken(resetToken: string, email: string): { valid: boolean; error?: string } {
  const cleanEmail = email.trim().toLowerCase();
  const tokenRecord = resetTokenStore.get(resetToken);
  const now = Date.now();

  if (!tokenRecord) {
    return { valid: false, error: 'Invalid or expired password reset session. Please request a new code.' };
  }
  if (tokenRecord.used) {
    return { valid: false, error: 'This password reset token has already been used.' };
  }
  if (now > tokenRecord.expiresAt) {
    resetTokenStore.delete(resetToken);
    return { valid: false, error: 'Password reset session has expired. Please request a new code.' };
  }
  if (tokenRecord.email !== cleanEmail) {
    return { valid: false, error: 'Token does not match the requested account.' };
  }
  return { valid: true };
}

export function consumeResetToken(resetToken: string, email: string) {
  const tokenRecord = resetTokenStore.get(resetToken);
  if (tokenRecord) {
    tokenRecord.used = true;
    resetTokenStore.delete(resetToken);
  }
  otpStore.delete(email.trim().toLowerCase());
}
