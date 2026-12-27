import { Router } from 'express';
import { checkDbConnection } from '../config/db.js';
import { getStorageStatus } from '../services/storageService.js';
import { env } from '../config/env.js';

export const healthRouter = Router();

healthRouter.get('/', async (_req, res) => {
  const db = await checkDbConnection();
  const storage = getStorageStatus();
  const ok = db.ok;

  res.status(ok ? 200 : 503).json({
    success: ok,
    data: {
      service: env.APP_NAME,
      environment: env.NODE_ENV,
      uptimeSeconds: Math.round(process.uptime()),
      database: {
        connected: db.ok,
        latencyMs: db.latencyMs,
        ...(env.NODE_ENV !== 'production' && db.error ? { detail: db.error } : {}),
      },
      storage: {
        activeDriver: storage.activeDriver,
        b2Configured: storage.b2Configured,
      },
      timestamp: new Date().toISOString(),
    },
  });
});
