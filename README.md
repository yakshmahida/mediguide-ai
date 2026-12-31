# MediGuide AI — NovaCare Multispeciality Hospital

> **Full-stack AI-powered hospital management, smart indoor navigation, real-time OPD queue, and clinical report-review platform.**

- **Live Demo:** https://mediguide-ai-khaki.vercel.app
- **Health Endpoint:** https://mediguide-ai-khaki.vercel.app/api/health

---

## Core Portals

### 1. Patient Portal
- Register, log in, and manage contact/emergency profile details.
- Browse departments/doctors, check available slots, and book/cancel appointments (transactional duplicate-slot prevention).
- Upload medical reports with MIME/size validation, consent confirmation, private authenticated download/preview, and doctor review responses.
- Track live OPD queue position, hospital journey milestones, and vitals history.
- Navigate inside the hospital with wheelchair-accessible route guidance.
- Use **NOVA AI** multilingual voice/text assistant with emergency triage routing.

### 2. Doctor Portal
- View assigned appointments, patient profiles, vitals history, and shared medical reports.
- Preview/download original PDF and image attachments securely, mark reports reviewed, and send clinical responses with structured recommendations.
- Manage live OPD queue (call next patient, priority updates, status transitions) and availability schedule/slots.

### 3. Admin Portal
- Restricted strictly to the authorized hospital administrator (`ADMIN_EMAIL`).
- Live PostgreSQL operational analytics, user role/status governance, and hospital-wide queue monitoring.
- Full CRUD management for **Departments**, **Hospital Services**, and **Doctor Profiles**.
- Filterable **Audit Logs** and real-time **System Health** diagnostics (database latency, AI mode, memory, uptime).

---

## Tech Stack

| Layer | Technologies |
|---|---|
| **Frontend** | React 19, TypeScript, Vite, Tailwind CSS, Framer Motion, Recharts, Lucide, Zustand |
| **Backend** | Node.js, Express, TypeScript, WebSockets (`ws`), Server-Sent Events (SSE) |
| **Database** | PostgreSQL (Supabase in production) via Prisma ORM |
| **Security** | JWT, bcrypt, Role-Based Access Control (RBAC), IDOR/BOLA guards, Helmet, strict CORS, rate limiting, immutable audit logs |
| **AI & i18n** | Server-side Gemini / OpenAI adapter with safe hospital fallback, multilingual translation & TTS |
| **Deployment** | Vercel (Frontend SPA + Express serverless API via `api/index.ts`) + Supabase PostgreSQL |

---

## Security Highlights
- Strict backend-enforced **RBAC**, **IDOR**, and **BOLA** authorization across all patient records, appointments, queue entries, and medical report downloads/reviews.
- Exclusive **System Admin** access enforced server-side via `ADMIN_EMAIL` (no public admin shortcut on the login page).
- Private report storage with MIME/size validation, randomized filenames, and authenticated download endpoints.
- Least-privilege production PostgreSQL role scoped to an isolated `mediguide` schema.
- Secrets are stored exclusively in environment variables (never committed to source control).

---

## Local Development

```bash
# 1. Install dependencies
npm install

# 2. Configure environment variables (placeholders only — do not commit real secrets)
cp server/.env.example server/.env

# 3. Generate Prisma client
npm --workspace=server exec prisma generate

# 4. Run frontend (http://localhost:5173) and backend (http://localhost:3001)
npm run dev
```

## Production Build

```bash
npm run vercel-build
```

## Environment Variables
See [`.env.example`](.env.example) and [`server/.env.example`](server/.env.example) for required variables (`DATABASE_URL`, `JWT_SECRET`, `NODE_ENV`, `CLIENT_URL`, optional `GEMINI_API_KEY` / `OPENAI_API_KEY`, and optional `RESEND_API_KEY` / SMTP settings).

*(No credentials or passwords are stored in this repository.)*
