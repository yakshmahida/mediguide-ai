import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import prisma from '../lib/prisma';

const JWT_SECRET = (() => {
  const secret = process.env.JWT_SECRET;
  if (secret && secret.trim().length >= 16) return secret.trim();
  if (process.env.NODE_ENV === 'production') {
    throw new Error('CRITICAL SECURITY ERROR: JWT_SECRET must be set (min 16 chars) in production.');
  }
  return 'mediguide_ai_dev_only_jwt_secret_change_in_prod';
})();

export type UserRole = 'patient' | 'doctor' | 'admin';

export const PRIMARY_ADMIN_EMAIL = (process.env.ADMIN_EMAIL || 'yakshmahida2510@gmail.com').trim().toLowerCase();

export function isAuthorizedSystemAdmin(email?: string): boolean {
  return Boolean(email && email.trim().toLowerCase() === PRIMARY_ADMIN_EMAIL);
}

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  patientId?: string;
  doctorId?: string;
  department?: string;
  phone?: string;
  iat?: number;
  exp?: number;
}

// In-memory token revocation timestamps per user (tracks time before which tokens are invalid)
const userTokenRevocations = new Map<string, number>();

export function revokeUserTokens(userId: string): void {
  userTokenRevocations.set(userId, Math.floor(Date.now() / 1000));
}

export function clearUserTokenRevocation(userId: string): void {
  userTokenRevocations.delete(userId);
}

// Extend express request with user object
declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

// Authenticate user via JWT Token with replay & revocation checks
export function authenticateUser(req: Request, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  let token: string | undefined;

  if (authHeader && authHeader.startsWith('Bearer ')) {
    token = authHeader.substring(7);
  } else if (typeof req.headers['x-auth-token'] === 'string') {
    token = req.headers['x-auth-token'];
  }

  if (token) {
    try {
      const decoded = jwt.verify(token, JWT_SECRET) as AuthUser;
      
      // Check if user tokens were revoked (e.g. after password reset / logout)
      const revokedBefore = userTokenRevocations.get(decoded.id);
      if (revokedBefore && decoded.iat && decoded.iat <= revokedBefore) {
        return res.status(401).json({ error: 'Session has been invalidated due to a security update. Please log in again.' });
      }

      req.user = decoded;
      return next();
    } catch (err) {
      return res.status(401).json({ error: 'Invalid or expired authentication token. Please log in again.' });
    }
  }

  return res.status(401).json({ error: 'Authentication required. Please provide a valid authorization token.' });
}

// Optional authentication middleware (populates req.user if valid token present, does not reject if absent)
export function optionalAuthenticateUser(req: Request, _res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  let token: string | undefined;

  if (authHeader && authHeader.startsWith('Bearer ')) {
    token = authHeader.substring(7);
  } else if (typeof req.headers['x-auth-token'] === 'string') {
    token = req.headers['x-auth-token'];
  }

  if (token) {
    try {
      const decoded = jwt.verify(token, JWT_SECRET) as AuthUser;
      const revokedBefore = userTokenRevocations.get(decoded.id);
      if (!revokedBefore || !decoded.iat || decoded.iat >= revokedBefore) {
        req.user = decoded;
      }
    } catch {}
  }

  return next();
}

// Role-Based Access Control (RBAC) middleware
export function requireRole(allowedRoles: UserRole[]) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Authentication required' });
    }

    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        error: `Access forbidden. This resource requires one of the following roles: [${allowedRoles.join(', ')}]. Your current role is '${req.user.role}'.`
      });
    }

    // Enforce exclusive system admin access for the configured primary admin email
    if (req.user.role === 'admin' && !isAuthorizedSystemAdmin(req.user.email)) {
      return res.status(403).json({
        error: 'Access forbidden. System Admin access is restricted exclusively to the authorized hospital administrator.'
      });
    }

    next();
  };
}

/**
 * Check if the authenticated user has ownership rights over a patient ID
 */
export function isPatientOwner(user: AuthUser, patientIdOrRecord: any): boolean {
  if (user.role === 'admin') return true;
  if (!user.patientId && !user.id && !user.email) return false;

  const targetId = typeof patientIdOrRecord === 'string'
    ? patientIdOrRecord
    : (patientIdOrRecord?.patientId || patientIdOrRecord?.id || patientIdOrRecord?.legacyPatientId);
  const targetEmail = typeof patientIdOrRecord === 'object' ? patientIdOrRecord?.email : null;

  // Direct match on patientId
  if (user.patientId && user.patientId === targetId) {
    return true;
  }

  // Cross-reference mapping for Patient A (Rahul Sharma):
  // Rahul Sharma is referenced as PATIENT_A, NC-2026-00101, DEMO_PATIENT, usr_pat_001, and pat_rahul_sharma
  const rahulIdentifiers = ['PATIENT_A', 'NC-2026-00101', 'DEMO_PATIENT', 'usr_pat_001', 'pat_rahul_sharma'];
  const userIsRahul = (user.patientId && rahulIdentifiers.includes(user.patientId)) ||
                      (user.email && (user.email.toLowerCase() === 'patienta@demo.com' || user.email.toLowerCase() === 'rahul@patient.com'));
  const targetIsRahul = targetId && rahulIdentifiers.includes(targetId);

  if (userIsRahul && targetIsRahul) {
    return true;
  }

  // Cross-reference mapping for Patient B (Priya Patel):
  const priyaIdentifiers = ['PATIENT_B', 'NC-2026-00102', 'usr_pat_002', 'pat_priya_patel'];
  const userIsPriya = (user.patientId && priyaIdentifiers.includes(user.patientId)) ||
                      (user.email && user.email.toLowerCase() === 'patientb@demo.com');
  const targetIsPriya = targetId && priyaIdentifiers.includes(targetId);

  if (userIsPriya && targetIsPriya) {
    return true;
  }

  // Direct match on user system ID
  if (user.id && user.id === targetId) {
    return true;
  }

  // Direct match on patient email
  if (targetEmail && user.email && targetEmail.toLowerCase() === user.email.toLowerCase()) {
    return true;
  }

  return false;
}

/**
 * Check if a doctor is authorized to view an individual patient's records
 * (e.g. through assigned appointments, shared reports, or active department clinic)
 * backed by PostgreSQL.
 */
export async function isDoctorAuthorizedForPatient(user: AuthUser, patientId: string): Promise<boolean> {
  if (user.role === 'admin') return true;
  if (user.role !== 'doctor') return false;

  const doctorId = user.doctorId;
  if (!doctorId && !user.name) return false;

  try {
    // Gather canonical patient aliases (patientId, legacyPatientId, id)
    const patient = await prisma.patients.findFirst({
      where: {
        OR: [
          { patientId },
          { legacyPatientId: patientId },
          { id: patientId },
        ],
      },
      select: { id: true, patientId: true, legacyPatientId: true, department: true },
    });

    const candidateIds = Array.from(new Set(
      [patientId, patient?.patientId, patient?.legacyPatientId, patient?.id].filter(Boolean) as string[]
    ));

    // 1. Check shared medical reports in PostgreSQL
    const sharedReport = await prisma.medical_reports.findFirst({
      where: {
        patientId: { in: candidateIds },
        OR: [
          ...(doctorId ? [{ doctorId }] : []),
          ...(user.name ? [{ doctorName: { equals: user.name, mode: 'insensitive' as const } }] : []),
        ],
      },
      select: { id: true },
    });
    if (sharedReport) return true;

    // 2. Check scheduled appointments in PostgreSQL
    const appointment = await prisma.appointments.findFirst({
      where: {
        patientId: { in: candidateIds },
        OR: [
          ...(doctorId ? [{ doctorId }] : []),
          ...(user.name ? [{ doctorName: { equals: user.name, mode: 'insensitive' as const } }] : []),
        ],
      },
      select: { id: true },
    });
    if (appointment) return true;

    // 3. Check active queue entries in PostgreSQL
    const queueEntry = await prisma.queue_entries.findFirst({
      where: {
        patientId: { in: candidateIds },
        OR: [
          ...(doctorId ? [{ doctorId }] : []),
          ...(user.name ? [{ doctorName: { equals: user.name, mode: 'insensitive' as const } }] : []),
        ],
      },
      select: { id: true },
    });
    if (queueEntry) return true;

    // 4. Check department matching
    if (user.department && patient?.department && patient.department.toLowerCase() === user.department.toLowerCase()) {
      return true;
    }
  } catch (err) {
    console.error('Error verifying doctor-patient relationship in PostgreSQL:', err);
  }

  return false;
}

export function generateToken(user: AuthUser): string {
  const cleanPayload: AuthUser = {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    patientId: user.patientId,
    doctorId: user.doctorId,
    department: user.department,
    phone: user.phone,
    iat: Math.floor(Date.now() / 1000)
  };
  return jwt.sign(cleanPayload, JWT_SECRET, { expiresIn: '24h' });
}

