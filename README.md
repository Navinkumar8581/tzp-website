# Tech Zen पाठशाला (TZP) — Official Website

**Computer Technology & Coaching Institute**  
**Director:** Navin Kumar  
**Phone:** 8581897198 | **WhatsApp:** 6207183991  
**Email:** techzenpathshala@gmail.com  
**Address:** Sherpur, Near Bank of Baroda, Muzaffarpur, Bihar, India.  
**Google Maps:** https://share.google/Qt2yikocxt7iD8EbD

---

## Architecture Overview

| Layer | Technology | Responsibility |
| --- | --- | --- |
| Frontend | React 19 + Vite + TypeScript + Tailwind CSS v4 | Public website & Admin UI |
| Frontend Hosting | Firebase Hosting | Static SPA delivery & HTTPS |
| Backend API | Node.js + Express + TypeScript + Zod | REST API (`/api/v1`), Auth, CSRF, Validation, Rate Limiting |
| Database | MySQL 8 / MariaDB (`mysql2/promise`) | 15 normalized relational tables (`utf8mb4`) |
| Media & Docs Storage | Backblaze B2 (S3 API) + local dev fallback | Gallery images, Hero/Logo, Library PDF/PPT files |

> **Important:** Firebase Hosting serves only the static React frontend. Node.js backend and MySQL must be hosted separately. See [docs/DEPLOYMENT.md](./docs/DEPLOYMENT.md) for hosting options and trade-offs.

---

## Local Development Setup

### 1. Prerequisites
- Node.js 20+ (`npm.cmd` on Windows if PowerShell script execution is restricted)
- MySQL / MariaDB (e.g., **XAMPP MySQL** running locally on `127.0.0.1:3306`)

### 2. Backend Setup
```bash
cd backend
cp .env.example .env
# Edit backend/.env — set a strong random JWT_SECRET and your MySQL DB_* values
# Generate JWT_SECRET:
# node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"

npm install
npm run db:test       # Verify MySQL connection
npm run db:migrate    # Create database & all 15 normalized tables
npm run db:seed       # Seed official TZP details, 9 courses, coaching classes & library tracks
npm run admin:bootstrap  # Secure one-time Admin account creation (NO hardcoded passwords!)
npm run dev           # Starts API at http://localhost:5000
```

### 3. Frontend Setup
```bash
cd frontend
cp .env.example .env
npm install
npm run dev           # Starts Vite at http://localhost:5173 (proxies /api to :5000)
```

### 4. Key URLs
- Public Website: `http://localhost:5173/`
- Computer Courses: `http://localhost:5173/computer-courses`
- Coaching Classes: `http://localhost:5173/coaching-classes`
- TZP Library (Open, No Student Login): `http://localhost:5173/library`
- Online Admission Form: `http://localhost:5173/admission`
- Admin Panel (Separate, Protected): `http://localhost:5173/admin/login`
- Backend Health Check: `http://localhost:5000/api/v1/health`

---

## Documentation
- [Deployment Guide (Firebase + Backend + MySQL)](./docs/DEPLOYMENT.md)
- [Backblaze B2 Storage Setup](./docs/BACKBLAZE_B2_SETUP.md)
- [MySQL Backup & Restore Guide](./docs/BACKUP_RESTORE.md)
- [Security Checklist](./docs/SECURITY_CHECKLIST.md)

## Security Reminders
- Never commit `.env`, `.firebaserc`, `serviceAccount*.json`, B2 keys, DB passwords, or Admin passwords.
- Public APIs never expose draft items, student admission records, or storage credentials.
- No Teacher/Student/Parent login exists — **Admin-only login** protects `/api/v1/admin/*`.
- No fake reviews, results, testimonials, fees, or durations are seeded.
