# Deployment Guide — Tech Zen पाठशाला (TZP)

Firebase Hosting hosts **only the static React frontend**. The Node.js Express backend and MySQL database must run on separate compatible services.

> **Cost Note:** No paid service is activated automatically. Choose a provider after reviewing current free-tier limits, region latency (prefer Mumbai/Singapore for India), backups, and HTTPS support.

---

## 1. Frontend — Firebase Hosting

```bash
cd frontend
# Copy .firebaserc.example -> .firebaserc and set YOUR_FIREBASE_PROJECT_ID
# Set production VITE_API_BASE_URL=https://api.your-backend-domain.com/api/v1 in frontend/.env
npm run build
npx firebase-tools login
npx firebase-tools deploy --only hosting
```

`frontend/firebase.json` already includes:
- SPA rewrite (`**` -> `/index.html`)
- Security headers (`nosniff`, `SAMEORIGIN`, `Referrer-Policy`, `Permissions-Policy`)
- `X-Robots-Tag: noindex, nofollow` on `/admin/**`
- Immutable caching for `/assets/**`

---

## 2. Backend Hosting Options (Node.js + Express)

| Provider | Pros | Trade-offs |
| --- | --- | --- |
| **Render** (Web Service) | Simple Git deploy, automatic HTTPS | Free tier sleeps after inactivity (cold start) |
| **Railway** | Fast Node + optional MySQL in one project | Usage-based pricing after trial credit |
| **Google Cloud Run** | Scales to zero, Mumbai (`asia-south1`) region, pairs cleanly with Firebase | Requires Dockerfile + IAM setup |
| **VPS (Ubuntu + PM2 + Nginx)** | Predictable cost, full control, zero cold starts | Manual OS/SSL/backup maintenance |

### Required Backend Production Environment Variables
- `NODE_ENV=production`
- `ALLOWED_ORIGINS=https://your-tzp-domain.web.app,https://your-custom-domain.com`
- `JWT_SECRET` (random 48+ byte hex string)
- `COOKIE_SECURE=true`
- `COOKIE_SAME_SITE=none` (required if frontend and backend are on different domains; use `lax` if same root domain!)
- `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD`, `DB_SSL=true`
- `STORAGE_DRIVER=b2` + `B2_*` variables (see [BACKBLAZE_B2_SETUP.md](./BACKBLAZE_B2_SETUP.md))

---

## 3. Managed MySQL Hosting Options

| Provider | Notes |
| --- | --- |
| **Aiven for MySQL** | Reliable managed MySQL, TLS enforced, free/starter tiers |
| **Railway MySQL** | Convenient if backend is also on Railway |
| **TiDB Cloud Serverless** | MySQL-compatible serverless with free tier |
| **Hostinger / cPanel MySQL** | Good if you already have hosting; verify remote TLS access |

Always run migrations and bootstrap Admin after pointing `.env` to production MySQL:
```bash
npm run build
npm run db:migrate
npm run db:seed
npm run admin:bootstrap
```
