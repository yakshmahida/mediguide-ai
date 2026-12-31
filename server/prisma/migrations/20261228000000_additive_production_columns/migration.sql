-- Non-destructive additive migration applied to mediguide_dev
-- Adds missing nullable profile & report review columns and missing enum values.

ALTER TABLE public.patients
  ADD COLUMN IF NOT EXISTS email text,
  ADD COLUMN IF NOT EXISTS "emergencyContactName" text,
  ADD COLUMN IF NOT EXISTS "emergencyContactPhone" text;

ALTER TABLE public.medical_reports
  ADD COLUMN IF NOT EXISTS "viewedAt" timestamp(3) without time zone,
  ADD COLUMN IF NOT EXISTS "reviewedAt" timestamp(3) without time zone,
  ADD COLUMN IF NOT EXISTS "reviewedBy" text,
  ADD COLUMN IF NOT EXISTS "doctorResponse" text,
  ADD COLUMN IF NOT EXISTS "responseTimestamp" timestamp(3) without time zone,
  ADD COLUMN IF NOT EXISTS recommendations text,
  ADD COLUMN IF NOT EXISTS "storagePath" text;

ALTER TYPE public."QueueStatus" ADD VALUE IF NOT EXISTS 'SKIPPED';
ALTER TYPE public."QueueStatus" ADD VALUE IF NOT EXISTS 'NO_SHOW';
ALTER TYPE public."AppointmentStatus" ADD VALUE IF NOT EXISTS 'Pending';
