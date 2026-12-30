import { Router } from 'express';
import { pool } from '../config/db.js';
import { requireAuth, requireCsrf, requirePermission, requireRole } from '../middleware/auth.js';
import {
  getBatchPerformanceAnalytics,
  getStudentPerformanceAnalytics,
} from '../services/analyticsService.js';
import { sendError, sendSuccess } from '../utils/errors.js';

export const imsAnalyticsRouter = Router();

imsAnalyticsRouter.use(requireAuth);
imsAnalyticsRouter.use(requireCsrf);

async function isTeacherAssignedToBatch(userId: number, batchId: number): Promise<boolean> {
  const [rows] = await pool.query(
    `SELECT 1 FROM batch_teachers bt INNER JOIN teachers t ON t.id = bt.teacher_id
     WHERE bt.batch_id = ? AND t.user_id = ? AND t.deleted_at IS NULL LIMIT 1`,
    [batchId, userId]
  );
  return (rows as Array<unknown>).length > 0;
}

async function isTeacherAssignedToStudent(userId: number, studentId: number): Promise<boolean> {
  const [rows] = await pool.query(
    `SELECT 1 FROM enrolments e
     INNER JOIN batch_teachers bt ON bt.batch_id = e.batch_id
     INNER JOIN teachers t ON t.id = bt.teacher_id
     WHERE e.student_id = ? AND e.status = 'active' AND t.user_id = ? AND t.deleted_at IS NULL
     LIMIT 1`,
    [studentId, userId]
  );
  return (rows as Array<unknown>).length > 0;
}

// Individual Student Performance Analytics (Admin, or Teacher for assigned student)
imsAnalyticsRouter.get(
  '/student/:studentId',
  requireRole('ADMIN', 'TEACHER'),
  requirePermission('reports.academic'),
  async (req, res, next) => {
    try {
      const studentId = Number(req.params.studentId);
      if (!Number.isInteger(studentId) || studentId <= 0) {
        sendError(res, 400, 'Invalid student ID.', 'INVALID_ID');
        return;
      }

      if (req.user!.role === 'TEACHER') {
        const ok = await isTeacherAssignedToStudent(req.user!.id, studentId);
        if (!ok) {
          sendError(res, 403, 'You are not assigned to this student.', 'FORBIDDEN');
          return;
        }
      }

      const publishedOnly = req.query.publishedOnly === 'true';
      const analytics = await getStudentPerformanceAnalytics(studentId, { publishedOnly });
      if (!analytics.student) {
        sendError(res, 404, 'Student not found.', 'NOT_FOUND');
        return;
      }
      sendSuccess(res, analytics);
    } catch (err) {
      next(err);
    }
  }
);

// Batch / Class Performance Analytics (Admin, or Teacher for assigned batch)
imsAnalyticsRouter.get(
  '/batch/:batchId',
  requireRole('ADMIN', 'TEACHER'),
  requirePermission('reports.academic'),
  async (req, res, next) => {
    try {
      const batchId = Number(req.params.batchId);
      if (!Number.isInteger(batchId) || batchId <= 0) {
        sendError(res, 400, 'Invalid batch ID.', 'INVALID_ID');
        return;
      }

      if (req.user!.role === 'TEACHER') {
        const ok = await isTeacherAssignedToBatch(req.user!.id, batchId);
        if (!ok) {
          sendError(res, 403, 'You are not assigned to this batch.', 'FORBIDDEN');
          return;
        }
      }

      const analytics = await getBatchPerformanceAnalytics(batchId);
      if (!analytics) {
        sendError(res, 404, 'Batch not found.', 'NOT_FOUND');
        return;
      }
      sendSuccess(res, analytics);
    } catch (err) {
      next(err);
    }
  }
);

// CSV Export for Batch or Student Analytics
imsAnalyticsRouter.get(
  '/export/excel',
  requireRole('ADMIN', 'TEACHER'),
  requirePermission('reports.academic'),
  async (req, res, next) => {
    try {
      const batchId = req.query.batchId ? Number(req.query.batchId) : null;
      const studentId = req.query.studentId ? Number(req.query.studentId) : null;
      let rows: Array<Record<string, unknown>> = [];
      let filename = 'tzp-performance-report.csv';

      if (studentId) {
        if (req.user!.role === 'TEACHER' && !(await isTeacherAssignedToStudent(req.user!.id, studentId))) {
          sendError(res, 403, 'Access denied.', 'FORBIDDEN');
          return;
        }
        const data = await getStudentPerformanceAnalytics(studentId, { publishedOnly: false });
        rows = data.examHistory as unknown as Array<Record<string, unknown>>;
        filename = `tzp-student-${studentId}-performance.csv`;
      } else if (batchId) {
        if (req.user!.role === 'TEACHER' && !(await isTeacherAssignedToBatch(req.user!.id, batchId))) {
          sendError(res, 403, 'Access denied.', 'FORBIDDEN');
          return;
        }
        const data = await getBatchPerformanceAnalytics(batchId);
        rows = (data?.allStudents ?? []) as unknown as Array<Record<string, unknown>>;
        filename = `tzp-batch-${batchId}-performance.csv`;
      }

      if (rows.length === 0) {
        res.setHeader('Content-Type', 'text/csv; charset=utf-8');
        res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
        res.send('\uFEFFNo performance records found\n');
        return;
      }

      const headers = Object.keys(rows[0]);
      const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
      const csv = [headers.join(','), ...rows.map((r) => headers.map((h) => esc(r[h])).join(','))].join('\r\n');
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
      res.send('\uFEFF' + csv);
    } catch (err) {
      next(err);
    }
  }
);
