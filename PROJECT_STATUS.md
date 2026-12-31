# MediGuide AI — Project Status

**Hospital:** NovaCare Multispeciality Hospital  
**Last Updated:** 2027-01-01

## Current Architecture
- **Frontend:** React 19 + TypeScript + Vite 8 + Tailwind CSS v4 + Framer Motion + Lucide + Recharts + Three.js (`client/`).
- **Backend:** Node.js + Express 4 + TypeScript + WebSocket (`ws` at `/ws/queue`) + Server-Sent Events (`/api/queue/stream`) (`server/`).
- **Database:** PostgreSQL 18 (`mediguide_dev`) via **Prisma ORM v6.19.3** (`server/prisma/schema.prisma`, `server/src/lib/prisma.ts`).
- **Storage:** Private local disk storage helper (`server/src/services/storageService.ts`) with MIME/size validation and authenticated download endpoint (`GET /api/reports/:id/download`).
- **Original Data Preserved:** `server/src/data/*.json` and `server/backups/data-before-postgres/` were left intact.

## Completed Phases / Work
- **Full PostgreSQL Migration (Prisma ORM v6.19.3):** All backend routes & services (`auth`, `hospital`, `patients`, `appointments`, `queue`, `reports`, `journey`, `admin`, `audit`) run on PostgreSQL 18 (`mediguide_dev`). Reproducible additive migration saved at `server/prisma/migrations/20261228000000_additive_production_columns/migration.sql`.
- **RBAC, IDOR, BOLA & Security Hardening:**
  - Fixed cross-doctor queue BOLA in `server/src/routes/queue.ts`.
  - Fixed doctor/patient `/assistant` & `/navigation` RBAC routing and session-clean **Switch User / Role** logout.
  - Strict CORS enforcement, fail-closed `JWT_SECRET` in production, immutable PostgreSQL audit logging, private disk report storage with MIME/size validation and authenticated `/download`.
- **Medical Report Sharing & Review Flow (End-to-End Fixed):**
  - Added authenticated `fetchReportBlobUrl()` & `downloadReportFile()` helpers in `client/src/lib/api.ts`.
  - Added original PDF/image preview & download inside the doctor's **Clinical Review** modal (`DoctorDashboardPage.tsx`).
  - Standardized report status to `'reviewed'`, fixed `recommendations` JSON array serialization, removed hardcoded age/gender payload.
- **New Features Added:**
  - **Live AI Provider Adapter** (`server/src/services/aiProvider.ts`): Supports `GEMINI_API_KEY` and `OPENAI_API_KEY` server-side with strict medical safety prompt and safe automatic fallback to local Mock AI.
  - **Admin Portal Full Management** (`AdminPage.tsx` + `AdminExtraTabs.tsx`): Added **Catalog CRUD** (Departments, Services, Doctors), **Audit Logs** (filterable live PostgreSQL viewer), **System Health** (DB latency, AI mode, memory, uptime), and **User Account Suspend/Activate**.
  - **Doctor Schedule Management** (`DoctorDashboardPage.tsx` + `PATCH /api/hospital/doctors/:id/schedule`): Doctors can manage available days and consultation slots in PostgreSQL (strictly own-schedule RBAC).
  - **Patient Self-Service Profile Modal** (`ProfileModal.tsx` accessible via **My Profile** in `Sidebar.tsx`): Patients can view their Patient ID, blood group, latest BP, and edit phone, email, address, and emergency contact.

## Latest Verification Results
- **Server & Client Production Builds (`npm run build`):** PASS (0 TypeScript errors, `vite build` 473ms).
- **Report Sharing QA Suite (`scratch/qaReportSharingFlow.mjs`):** **14 PASSED, 0 FAILED**.
- **PostgreSQL Integration & Security Suite (`scratch/verifyPostgresIntegration.mjs`):** **17 PASSED, 0 FAILED**.
- **Full Feature Check (`scratch/checkAllFeatures.mjs`):** **15 PASSED, 0 FAILED**.
- **Final Regression Suite (`scratch/runFinalRegression.mjs`):** **9 PASSED, 0 FAILED**.

## Ready for Deployment Checklist
1. Initialize Git repository, verify `.env` files remain ignored, and commit this baseline.
2. Provision **managed PostgreSQL** (e.g. Supabase Postgres / Neon / Railway) and set `DATABASE_URL` in production backend env.
3. Deploy **backend** (`server/`) to a persistent Node.js host supporting WebSockets (Railway / Render / Fly.io) with `NODE_ENV=production`, strong `JWT_SECRET`, `CLIENT_URL`, and optional `GEMINI_API_KEY` / `OPENAI_API_KEY` & `RESEND_API_KEY` / SMTP.
4. Deploy **frontend** (`client/`) to Vercel with `VITE_API_URL` pointing to the deployed backend URL.
5. Before handling real patient data: switch `storageService.ts` to private cloud object storage (S3/GCS/R2/Supabase Storage), move in-memory OTP/lockout/revocation maps to Redis/PostgreSQL for horizontal scaling, and complete HIPAA/DPDP compliance review.
