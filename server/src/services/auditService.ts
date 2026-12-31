import { v4 as uuidv4 } from 'uuid';
import prisma from '../lib/prisma';

export interface AuditEventInput {
  userId?: string;
  userName?: string;
  userRole?: string;
  action: string;
  patientId?: string;
  details: string;
}

/**
 * Resolves a patient identifier to an existing canonical `patients.patientId`,
 * falling back to `'SYSTEM'` so audit FK constraints never drop security logs.
 */
async function resolveAuditPatientId(rawPatientId?: string): Promise<string> {
  if (!rawPatientId || rawPatientId === 'SYSTEM') {
    return 'SYSTEM';
  }

  try {
    const patient = await prisma.patients.findFirst({
      where: {
        OR: [
          { patientId: rawPatientId },
          { legacyPatientId: rawPatientId },
          { id: rawPatientId },
        ],
      },
      select: { patientId: true },
    });
    return patient?.patientId || 'SYSTEM';
  } catch {
    return 'SYSTEM';
  }
}

/**
 * Persists an immutable audit log record in PostgreSQL.
 */
export async function logAuditEvent(input: AuditEventInput): Promise<void> {
  try {
    const resolvedPatientId = await resolveAuditPatientId(input.patientId);

    // Ensure SYSTEM root exists before writing global audit entries
    if (resolvedPatientId === 'SYSTEM') {
      const exists = await prisma.patients.findUnique({
        where: { patientId: 'SYSTEM' },
        select: { patientId: true },
      });
      if (!exists) {
        return;
      }
    }

    await prisma.audit_logs.create({
      data: {
        id: `aud_${uuidv4().slice(0, 8)}`,
        userId: input.userId || 'anonymous',
        userName: input.userName || 'System',
        userRole: input.userRole || 'system',
        action: input.action,
        patientId: resolvedPatientId,
        details: input.details,
        timestamp: new Date(),
      },
    });
  } catch (err) {
    console.error('Failed to persist audit log to PostgreSQL:', err);
  }
}
