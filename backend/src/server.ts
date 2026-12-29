import path from 'node:path';
import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import { allowedOrigins, env } from './config/env.js';
import { closeDbPool } from './config/db.js';
import { generalApiLimiter } from './middleware/rateLimit.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { healthRouter } from './routes/healthRoutes.js';
import { authRouter } from './routes/authRoutes.js';
import { publicRouter } from './routes/publicRoutes.js';
import { adminRouter } from './routes/adminRoutes.js';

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

const mobileAppOrigins = new Set(['https://localhost', 'capacitor://localhost']);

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

app.get('/', (_req, res) => {
  res.json({
    service: env.APP_NAME,
    version: 'v1',
    health: '/api/v1/health',
  });
});

app.use(notFoundHandler);
app.use(errorHandler);

const server = app.listen(env.PORT, () => {
  console.log(`[${env.APP_NAME}] Listening on http://localhost:${env.PORT} (${env.NODE_ENV})`);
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
