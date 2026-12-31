# 🛡️ MediGuide AI — Comprehensive RBAC, IDOR/BOLA Protection & Security Suite

> **Production-grade Authentication, Role-Based Access Control, and Object-Level Authorization for MediGuide AI.**  
> Eliminates IDOR (Insecure Direct Object References) and BOLA (Broken Object Level Authorization) vulnerabilities on all patient reports, doctor inboxes, and administrative services.

---

## 🔐 1. Safe Demo Credentials Matrix

| Actor | Persona Name | Email | Password | Role | Entity Identifier |
|---|---|---|---|---|---|
| **Patient A** | Rahul Sharma | `rahul@patient.com` | `patient123` | `patient` | `patientId: DEMO_PATIENT` |
| **Patient B** | Priya Patel | `priya@patient.com` | `patient123` | `patient` | `patientId: PATIENT_002` |
| **Doctor A** | Dr. Suresh Kumar | `suresh.kumar@novacare.com` | `doctor123` | `doctor` | `doctorId: dr_suresh_kumar` (Orthopedics) |
| **Doctor B** | Dr. Ananya Sharma | `ananya.sharma@novacare.com` | `doctor123` | `doctor` | `doctorId: dr_ananya_sharma` (Cardiology) |
| **Admin** | SuperAdmin | `admin@novacare.com` | `admin123` | `admin` | System Administration & User Management |

---

## 🛡️ 2. Verified Security Test Cases (10 Matrix Points)

All security checks are enforced on the **backend/database layer** (`server/src/routes/reports.ts` and `server/src/middleware/auth.ts`):

```
+----+---------------------------------------------------------------+-----------------+------------------+
| #  | Security Test Case                                            | Expected Status | Live Result      |
+----+---------------------------------------------------------------+-----------------+------------------+
| 1  | Patient A accesses Patient A's own report                     | 200 OK          | ✅ ALLOWED       |
| 2  | IDOR Prevention: Patient A tampers URL for Patient B's report | 403 Forbidden   | 🛡️ BLOCKED (403) |
| 3  | BOLA Prevention: Patient A queries Patient B's list           | 403 Forbidden   | 🛡️ BLOCKED (403) |
| 4  | Doctor A accesses report explicitly shared with Doctor A      | 200 OK          | ✅ ALLOWED       |
| 5  | BOLA Prevention: Doctor A attempts to view Doctor B's report  | 403 Forbidden   | 🛡️ BLOCKED (403) |
| 6  | Doctor A attempts to query Doctor B's clinical inbox          | 403 Forbidden   | 🛡️ BLOCKED (403) |
| 7  | Privilege Escalation: Patient queries /api/auth/users         | 403 Forbidden   | 🛡️ BLOCKED (403) |
| 8  | Privilege Escalation: Doctor queries /api/auth/users          | 403 Forbidden   | 🛡️ BLOCKED (403) |
| 9  | Admin accesses user directory and updates permissions         | 200 OK          | ✅ ALLOWED       |
| 10 | Unauthenticated request without JWT Bearer token              | 401 Unauth      | 🛡️ BLOCKED (401) |
+----+---------------------------------------------------------------+-----------------+------------------+
```

---

## 💻 3. How to Test Each Security Case Locally

### Option A: Interactive In-App Live Security Audit Suite
1. Open **[http://localhost:5173/security-audit](http://localhost:5173/security-audit)** (or click **"🛡️ Security Audit"** in the sidebar).
2. Click **"Run All 10 Security Tests"**.
3. Watch the live backend test execution output confirming all 10 authorization boundaries!

### Option B: Manual UI Testing
1. **Patient Isolation**:
   - Go to **`/login`** ➔ Click **"👤 Rahul Sharma (Patient A)"**.
   - Navigate to **"Medical Reports"** ➔ Verify only Rahul's Knee MRI report is visible.
   - Try navigating to **`/doctor`** ➔ Blocked with RBAC restricted screen.
2. **Doctor Isolation**:
   - Switch role to **"👨‍⚕️ Dr. Suresh Kumar (Doctor A)"** (Orthopedics).
   - Verify only the Knee MRI report appears in his inbox. Priya's Lipid Profile report does **NOT** appear!
   - Switch role to **"👨‍⚕️ Dr. Ananya Sharma (Doctor B)"** (Cardiology).
   - Notice that Dr. Ananya only sees Priya's Lipid Profile report. She cannot see Dr. Suresh's reports!
3. **End-to-End Clinical Feedback**:
   - As Doctor A, open Rahul's report, mark as reviewed, type clinical feedback, and click **"Send Response to Patient"**.
   - Switch back to Patient A ➔ Open **"Medical Reports"** ➔ See the updated physician response!

---

## 🚀 4. Deploying to Vercel

MediGuide AI is configured for full-stack deployment on Vercel:

### Step 1: Deploy with Vercel CLI or GitHub
- **Via Vercel Web Dashboard**:
  1. Push your code to GitHub / GitLab / Bitbucket.
  2. Import the repository in [vercel.com/new](https://vercel.com/new).
  3. Keep the default settings (Vercel uses `vercel.json` automatically).
  4. Click **Deploy**.

- **Via Vercel CLI**:
  ```bash
  npm i -g vercel
  vercel
  ```

### Architecture on Vercel:
- **Frontend**: React + Vite SPA served from `client/dist` with client-side routing fallback.
- **Backend**: Express API served as a Vercel Serverless Function via `api/index.ts` routing all `/api/*` and `/health` requests seamlessly.
- **Environment Variables (Optional)**:
  - `JWT_SECRET`: Custom secret for signing tokens.
  - `RESEND_API_KEY`: For real transactional OTP emails (if configured).

