import path from 'node:path';
import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import { allowedOrigins, env } from './config/env.js';
import { closeDbPool, pool } from './config/db.js';
import { generalApiLimiter } from './middleware/rateLimit.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { healthRouter } from './routes/healthRoutes.js';
import { authRouter } from './routes/authRoutes.js';
import { publicRouter } from './routes/publicRoutes.js';
import { adminRouter } from './routes/adminRoutes.js';
import { imsAuthRouter } from './routes/imsAuthRoutes.js';
import { imsAdminRouter } from './routes/imsAdminRoutes.js';
import { imsPortalRouter } from './routes/imsPortalRoutes.js';
import { imsCoursesBatchesRouter } from './routes/imsCoursesBatchesRoutes.js';
import { imsTeachersRouter } from './routes/imsTeachersRoutes.js';
import { imsStudentsRouter } from './routes/imsStudentsRoutes.js';
import { imsParentsRouter } from './routes/imsParentsRoutes.js';
import { imsAttendanceRouter } from './routes/imsAttendanceRoutes.js';
import { imsTimetableRouter } from './routes/imsTimetableRoutes.js';
import { imsFeesRouter } from './routes/imsFeesRoutes.js';
import { imsQuestionBankRouter } from './routes/imsQuestionBankRoutes.js';
import { imsExamsRouter } from './routes/imsExamsRoutes.js';
import { imsResultsRouter } from './routes/imsResultsRoutes.js';
import { imsAnalyticsRouter } from './routes/imsAnalyticsRoutes.js';
import { imsCentralReportsRouter } from './routes/imsCentralReportsRoutes.js';

const app = express();

// Trust first reverse proxy when deployed behind Render/Railway/Nginx/Cloud Run
if (env.NODE_ENV === 'production') {
  app.set('trust proxy', 1);
}

app.use(
  helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  })
);

const mobileAppOrigins = new Set([
  'https://localhost',
  'capacitor://localhost',
  'http://localhost:5173',
  'http://localhost:4173',
]);

app.use(
  cors({
    origin(origin, callback) {
      // Allow same-origin / curl / server-to-server requests with no Origin header
      if (!origin) {
        callback(null, true);
        return;
      }
      if (allowedOrigins.includes(origin) || mobileAppOrigins.has(origin)) {
        callback(null, true);
        return;
      }
      callback(new Error(`Origin ${origin} not allowed by CORS`));
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'X-CSRF-Token'],
  })
);

app.use(cookieParser());
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: false, limit: '1mb' }));
app.use('/api', generalApiLimiter);

// Local development uploads static route (ONLY active when B2 is not enabled!)
if (env.STORAGE_DRIVER === 'local') {
  app.use(
    '/uploads-dev',
    express.static(path.resolve(env.LOCAL_UPLOAD_DIR), {
      dotfiles: 'deny',
      index: false,
      setHeaders: (res, filePath) => {
        res.setHeader('X-Content-Type-Options', 'nosniff');
        const ext = path.extname(filePath).toLowerCase();
        if (ext === '.pdf') {
          res.setHeader('Content-Security-Policy', "default-src 'none'; object-src 'self'");
        } else if (['.jpg', '.jpeg', '.png', '.webp', '.gif'].includes(ext)) {
          res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
        } else {
          // Force download for PPT/PPTX or any non-image/non-pdf file so it never executes in browser
          res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
          res.setHeader('Content-Disposition', 'attachment');
        }
      },
    })
  );
}

// API v1 routes
app.use('/api/v1/health', healthRouter);
app.use('/api/v1/auth', authRouter);
app.use('/api/v1/public', publicRouter);
app.use('/api/v1/admin', adminRouter);
app.use('/api/v1/ims/auth', imsAuthRouter);
app.use('/api/v1/ims/admin', imsAdminRouter);
app.use('/api/v1/ims/portal', imsPortalRouter);
app.use('/api/v1/ims', imsCoursesBatchesRouter);
app.use('/api/v1/ims/teachers', imsTeachersRouter);
app.use('/api/v1/ims/students', imsStudentsRouter);
app.use('/api/v1/ims/parents', imsParentsRouter);
app.use('/api/v1/ims/attendance', imsAttendanceRouter);
app.use('/api/v1/ims/timetable', imsTimetableRouter);
app.use('/api/v1/ims/fees', imsFeesRouter);
app.use('/api/v1/ims/question-bank', imsQuestionBankRouter);
app.use('/api/v1/ims/exams', imsExamsRouter);
app.use('/api/v1/ims/results', imsResultsRouter);
app.use('/api/v1/ims/analytics', imsAnalyticsRouter);
app.use('/api/v1/ims/reports', imsCentralReportsRouter);

app.get('/', (_req, res) => {
  res.json({
    service: env.APP_NAME,
    version: 'v1',
    health: '/api/v1/health',
  });
});

app.use(notFoundHandler);
app.use(errorHandler);

async function ensureEnhancementColumns() {
  const alters = [
    'ALTER TABLE contact_settings ADD COLUMN authorized_signature_name VARCHAR(120) NULL',
    'ALTER TABLE contact_settings ADD COLUMN authorized_signature_url TEXT NULL',
    "ALTER TABLE announcements ADD COLUMN target_audience ENUM('ALL', 'PUBLIC', 'PARENT', 'STUDENT', 'TEACHER') NOT NULL DEFAULT 'ALL'",
    'ALTER TABLE announcements ADD COLUMN starts_at DATETIME NULL',
    'ALTER TABLE announcements ADD COLUMN ends_at DATETIME NULL',
  ];
  for (const sql of alters) {
    try {
      await pool.query(sql);
    } catch {
      // Column already exists or table will be migrated
    }
  }
}

const server = app.listen(env.PORT, () => {
  console.log(`[${env.APP_NAME}] Listening on http://localhost:${env.PORT} (${env.NODE_ENV})`);
  void ensureEnhancementColumns();
});

async function shutdown(signal: string) {
  console.log(`[shutdown] Received ${signal}. Closing server gracefully...`);
  server.close(async () => {
    await closeDbPool().catch((err) => console.error('[shutdown] DB pool close error:', err));
    console.log('[shutdown] Clean exit complete.');
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 10000).unref();
}

process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('SIGTERM', () => void shutdown('SIGTERM'));
