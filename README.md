# MediGuide AI — NovaCare Multispeciality Hospital

[![Live Demo](https://img.shields.io/badge/Live%20Demo-Vercel-000000?style=for-the-badge&logo=vercel)](https://mediguide-ai-khaki.vercel.app)
[![GitHub](https://img.shields.io/badge/GitHub-Repository-181717?style=for-the-badge&logo=github)](https://github.com/yakshmahida/mediguide-ai)

---

## 1. Project Overview

**MediGuide AI** is a full-stack, AI-powered hospital management, patient assistance, indoor navigation, and real-time OPD queue platform built for **NovaCare Multispeciality Hospital**.

It unifies **Patients**, **Doctors**, and **Hospital Administrators** inside one secure, responsive, multilingual platform backed by **PostgreSQL** and **Prisma ORM** — delivering connected workflows from appointment booking and live queue check-in to medical report sharing, clinician review, and operational analytics.

---

## 2. Problem & Solution

### The Problem
- Patients struggle to navigate large multispeciality hospitals, understand department timings, track waiting times, and share diagnostic reports before consultations.
- Doctors juggle scattered queues, manual report reviews, and disconnected patient history.
- Administrators lack real-time visibility into live OPD bottlenecks, department load, account permissions, and security audit trails.

### The Solution
MediGuide AI brings every hospital touchpoint into a single connected platform:
- **Self-Service Patient Experience:** Online slot booking with conflict prevention, real-time queue status, interactive wheelchair-friendly wayfinding, secure report uploads, and a multilingual AI assistant (**NOVA**).
- **Streamlined Clinical Workspace:** Doctors get scoped queues, original report previews/downloads, AI preliminary summaries (flagged for clinician verification), structured responses, and schedule controls.
- **Centralized Hospital Governance:** Administrators monitor live PostgreSQL metrics, manage departments/services/doctors, control user roles/status, inspect immutable audit logs, and track system health.

---

## 3. Live Demo

- **Live Application:** https://mediguide-ai-khaki.vercel.app
- **API Health Check:** https://mediguide-ai-khaki.vercel.app/api/health
- **Source Code:** https://github.com/yakshmahida/mediguide-ai

*(No passwords or sensitive credentials are stored in this repository.)*

---

## 4. Tech Stack

| Layer | Technologies |
|---|---|
| **Frontend** | React 19, TypeScript, Vite 8, Tailwind CSS v4, Framer Motion, Recharts, Lucide Icons, Zustand, React Router |
| **Backend** | Node.js, Express 4, TypeScript, WebSockets (`ws`), Server-Sent Events (SSE) |
| **Database & ORM** | PostgreSQL (Supabase in production, isolated `mediguide` schema), Prisma ORM v6 |
| **Security & Auth** | JWT, bcrypt, Role-Based Access Control (RBAC), IDOR/BOLA guards, Helmet, strict CORS, rate limiting, audit logging |
| **AI & Voice / i18n** | Server-side Gemini / OpenAI adapter with safe hospital fallback, multilingual translation & TTS |
| **Deployment** | Vercel (Frontend SPA + Express Serverless API via `api/index.ts`) + Supabase PostgreSQL |

---

## 5. Architecture Diagram

```mermaid
flowchart TB
  subgraph Client["Frontend (React 19 + TypeScript + Vite)"]
    UI_P["Patient Portal\n(Dashboard, Booking, Reports, Journey, Map)"]
    UI_D["Doctor Portal\n(Live Queue, Report Review, Schedule)"]
    UI_A["Admin Portal\n(Analytics, Catalog CRUD, Audit Logs, Health)"]
    NOVA["NOVA AI Assistant\n(Multilingual Voice & Text)"]
  end

  subgraph API["Backend (Node.js + Express + TypeScript)"]
    AUTH["Auth & Security Middleware\n(JWT, bcrypt, RBAC, IDOR/BOLA, CORS, Rate Limit)"]
    REST["REST API Routes\n(/auth, /hospital, /appointments, /patients,\n/queue, /reports, /journey, /admin, /agent)"]
    RT["Real-Time Engine\n(WebSocket /ws/queue & SSE /api/queue/stream)"]
    AI["AI Provider Adapter\n(Gemini / OpenAI + Safe Mock Fallback)"]
    STORE["Secure Report Storage\n(MIME/Size Validation & Auth Downloads)"]
  end

  subgraph Data["Database Layer (Supabase PostgreSQL via Prisma ORM)"]
    DB[("mediguide Schema\n14 Relational Tables\n(users, patients, doctors, departments,\nappointments, queue_entries, medical_reports,\nvitals_records, audit_logs, patient_journeys, ...)")]
  end

  UI_P --> AUTH
  UI_D --> AUTH
  UI_A --> AUTH
  NOVA --> AUTH
  AUTH --> REST
  UI_P -. "Live Updates" .-> RT
  UI_D -. "Live Updates" .-> RT
  REST --> AI
  REST --> STORE
  REST --> DB
  RT --> DB
  STORE --> DB
```

---

## 6. Features

### Patient Portal
- Account registration, login, and OTP password recovery support.
- Self-service **My Profile** modal (Patient ID, blood group, latest BP, edit phone/email/address/emergency contact).
- Browse departments & doctors, check live slot availability, book and cancel appointments with transactional duplicate-slot prevention (`409` conflict handling).
- Upload medical reports (PDF/JPEG/PNG/WebP, max 10 MB) with explicit consent, authenticated preview/download, and view clinician review notes & recommendations.
- Track real-time OPD queue position, vitals history, and step-by-step hospital journey milestones.
- Interactive indoor hospital navigation with wheelchair-friendly routing guidance.

### Doctor Portal
- Scoped live OPD queue management (call next patient, priority escalation, status transitions, duty status).
- Assigned patient directory, medical history, and clinical vitals recording with automatic BMI calculation.
- Shared reports inbox with inline **PDF/image preview**, authenticated file download, AI preliminary summary card, mark-as-reviewed workflow, and clinical response composer.
- **My Schedule** tab to manage available days and consultation slots in PostgreSQL.

### Admin Portal
- Exclusive System Admin access enforced server-side via `ADMIN_EMAIL` (hidden from public login shortcuts; top-right **Admin Portal** button shown only to the authorized admin).
- Live PostgreSQL operational analytics (patients, doctors, appointments, queues, reports, wait times, hourly/weekly traffic).
- User governance with role updates and **Suspend / Activate** account status controls.
- Full **Catalog CRUD** for Departments, Hospital Services, and Doctor Profiles.
- Filterable **Immutable Audit Logs** and live **System Health** diagnostics (PostgreSQL latency, AI mode, memory, uptime).

### AI, Multilingual & Security
- **NOVA AI Assistant** supporting English and Indian languages with emergency triage routing and strict non-diagnostic medical safety rules.
- Backend-enforced **RBAC**, **IDOR**, and **BOLA** authorization across every sensitive endpoint (including cross-doctor queue protection and private report downloads).
- Least-privilege production database role scoped strictly to the `mediguide` schema.

---

## 7. Setup Instructions

### Prerequisites
- **Node.js** 18+ (tested on Node 24)
- **PostgreSQL** 15+ (local or managed, e.g., Supabase)

### Local Development

```bash
# 1. Clone the repository
git clone https://github.com/yakshmahida/mediguide-ai.git
cd mediguide-ai

# 2. Install workspace dependencies
npm install

# 3. Configure environment variables (placeholders only — never commit real secrets)
cp server/.env.example server/.env
# Edit server/.env and set DATABASE_URL, JWT_SECRET, and optional AI/email keys

# 4. Generate Prisma Client
npm --workspace=server exec prisma generate

# 5. Start both frontend (http://localhost:5173) and backend (http://localhost:3001)
npm run dev
```

### Production Build

```bash
npm run vercel-build
```

### Required Environment Variables
See [`.env.example`](.env.example) and [`server/.env.example`](server/.env.example):

| Variable | Description |
|---|---|
| `DATABASE_URL` | PostgreSQL connection string (append `?schema=mediguide&sslmode=require&pgbouncer=true` for Supabase pooler) |
| `JWT_SECRET` | Strong random secret (min 32 characters, required in production) |
| `NODE_ENV` | `development` or `production` |
| `CLIENT_URL` | Allowed frontend origin(s) for strict CORS |
| `ADMIN_EMAIL` | Optional override for exclusive System Admin email |
| `GEMINI_API_KEY` / `OPENAI_API_KEY` | Optional — enables live NOVA AI responses (falls back to safe hospital Mock AI if unset) |
| `RESEND_API_KEY` / `SMTP_*` | Optional — enables live OTP password-reset emails |

### Notes for Production Deployment
- On **Vercel**, REST APIs run via `api/index.ts` and the frontend builds to `client/dist`. Persistent WebSockets (`/ws/queue`) require a stateful Node.js host (e.g. Railway/Render) if you want long-lived WS connections instead of SSE/polling.
- Before handling real patient data, switch report storage to private cloud object storage (S3 / R2 / Supabase Storage), move in-memory OTP/lockout/revocation maps to Redis or PostgreSQL, and complete a privacy/security compliance review (HIPAA/DPDP).
