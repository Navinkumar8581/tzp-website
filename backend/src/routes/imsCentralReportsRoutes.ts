import { Router } from 'express';
import { pool } from '../config/db.js';
import { requireAuth, requireCsrf, requireRole } from '../middleware/auth.js';
import { sendError, sendSuccess } from '../utils/errors.js';

export const imsCentralReportsRouter = Router();

imsCentralReportsRouter.use(requireAuth);
imsCentralReportsRouter.use(requireCsrf);

interface ReportFilterParams {
  category: string;
  subType: string;
  courseId: number | null;
  batchId: number | null;
  subjectId: number | null;
  studentId: number | null;
  examId: number | null;
  dateFrom: string | null;
  dateTo: string | null;
  paymentStatus: string | null;
  page: number;
  pageSize: number;
}

function parseReportParams(query: Record<string, unknown>): ReportFilterParams {
  const isoDate = (v: unknown) =>
    typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null;

  return {
    category:
      typeof query.category === 'string'
        ? query.category.replace(/[^a-z0-9_-]/gi, '').slice(0, 32) || 'student'
        : 'student',
    subType:
      typeof query.subType === 'string'
        ? query.subType.replace(/[^a-z0-9_-]/gi, '').slice(0, 32) || 'profile'
        : 'profile',
    courseId: query.courseId ? Number(query.courseId) || null : null,
    batchId: query.batchId ? Number(query.batchId) || null : null,
    subjectId: query.subjectId ? Number(query.subjectId) || null : null,
    studentId: query.studentId ? Number(query.studentId) || null : null,
    examId: query.examId ? Number(query.examId) || null : null,
    dateFrom: isoDate(query.dateFrom),
    dateTo: isoDate(query.dateTo),
    paymentStatus:
      typeof query.paymentStatus === 'string' &&
      ['Pending', 'Partial', 'Paid', 'Overdue'].includes(query.paymentStatus)
        ? query.paymentStatus
        : null,
    page: Math.max(1, Number(query.page) || 1),
    pageSize: Math.min(Math.max(Number(query.pageSize) || 25, 1), 500),
  };
}

async function runCentralReport(
  params: ReportFilterParams,
  user: { id: number; role: string; permissions: string[] },
  paginate: boolean
): Promise<
  | { ok: false; status: number; code: string; message: string }
  | {
      ok: true;
      rows: Array<Record<string, unknown>>;
      total: number;
      page: number;
      pageSize: number;
    }
> {
  const isTeacher = user.role === 'TEACHER';

  if (params.category === 'fee') {
    if (user.role !== 'ADMIN' && !user.permissions.includes('reports.financial')) {
      return {
        ok: false,
        status: 403,
        code: 'FORBIDDEN',
        message: 'Financial reports require Admin or reports.financial permission.',
      };
    }
  }

  const teacherBatchScope = (batchAlias: string) =>
    isTeacher
      ? `EXISTS (SELECT 1 FROM batch_teachers bt INNER JOIN teachers t ON t.id = bt.teacher_id WHERE bt.batch_id = ${batchAlias} AND t.user_id = ?)`
      : '1=1';

  const limitClause = paginate ? 'LIMIT ? OFFSET ?' : '';
  const offset = (params.page - 1) * params.pageSize;

  // A. STUDENT REPORTS
  if (params.category === 'student') {
    const conds = ['st.deleted_at IS NULL'];
    const qParams: unknown[] = [];

    if (isTeacher) {
      conds.push(
        `EXISTS (SELECT 1 FROM enrolments e2 INNER JOIN batch_teachers bt ON bt.batch_id = e2.batch_id INNER JOIN teachers t ON t.id = bt.teacher_id WHERE e2.student_id = st.id AND e2.status = 'active' AND t.user_id = ?)`
      );
      qParams.push(user.id);
    }
    if (params.studentId) {
      conds.push('st.id = ?');
      qParams.push(params.studentId);
    }
    if (params.courseId) {
      conds.push(
        `EXISTS (SELECT 1 FROM enrolments e3 WHERE e3.student_id = st.id AND e3.course_id = ? AND e3.status = 'active')`
      );
      qParams.push(params.courseId);
    }
    if (params.batchId) {
      conds.push(
        `EXISTS (SELECT 1 FROM enrolments e4 WHERE e4.student_id = st.id AND e4.batch_id = ? AND e4.status = 'active')`
      );
      qParams.push(params.batchId);
    }
    if (params.dateFrom) {
      conds.push('st.admission_date >= ?');
      qParams.push(params.dateFrom);
    }
    if (params.dateTo) {
      conds.push('st.admission_date <= ?');
      qParams.push(params.dateTo);
    }

    const where = `WHERE ${conds.join(' AND ')}`;
    const [[cnt]] = (await pool.query(
      `SELECT COUNT(*) AS total FROM students st ${where}`,
      qParams
    )) as [Array<{ total: number }>, unknown];

    const execParams = paginate ? [...qParams, params.pageSize, offset] : qParams;
    const [rows] = await pool.query(
      `SELECT st.student_id AS student_code, st.full_name, st.mobile, st.father_guardian_name,
              st.admission_date, st.status,
              (SELECT GROUP_CONCAT(DISTINCT c.name SEPARATOR ', ')
               FROM enrolments e INNER JOIN courses c ON c.id = e.course_id
               WHERE e.student_id = st.id AND e.status = 'active') AS active_courses,
              (SELECT GROUP_CONCAT(DISTINCT b.name SEPARATOR ', ')
               FROM enrolments e INNER JOIN batches b ON b.id = e.batch_id
               WHERE e.student_id = st.id AND e.status = 'active') AS active_batches
       FROM students st
       ${where}
       ORDER BY st.created_at DESC
       ${limitClause}`,
      execParams
    );

    return {
      ok: true,
      rows: rows as Array<Record<string, unknown>>,
      total: Number(cnt.total),
      page: params.page,
      pageSize: params.pageSize,
    };
  }

  // B. ATTENDANCE REPORTS
  if (params.category === 'attendance') {
    const conds = ['st.deleted_at IS NULL'];
    const qParams: unknown[] = [];

    if (isTeacher) {
      conds.push(teacherBatchScope('sa.batch_id'));
      qParams.push(user.id);
    }
    if (params.batchId) {
      conds.push('sa.batch_id = ?');
      qParams.push(params.batchId);
    }
    if (params.courseId) {
      conds.push('b.course_id = ?');
      qParams.push(params.courseId);
    }
    if (params.studentId) {
      conds.push('sa.student_id = ?');
      qParams.push(params.studentId);
    }
    if (params.dateFrom) {
      conds.push('sa.attendance_date >= ?');
      qParams.push(params.dateFrom);
    }
    if (params.dateTo) {
      conds.push('sa.attendance_date <= ?');
      qParams.push(params.dateTo);
    }
    if (params.subType === 'absent') {
      conds.push("sa.status = 'Absent'");
    }

    const where = `WHERE ${conds.join(' AND ')}`;
    if (params.subType === 'percentage') {
      const [[cnt]] = (await pool.query(
        `SELECT COUNT(DISTINCT st.id) AS total
         FROM student_attendance sa
         INNER JOIN students st ON st.id = sa.student_id
         INNER JOIN batches b ON b.id = sa.batch_id
         ${where}`,
        qParams
      )) as [Array<{ total: number }>, unknown];

      const execParams = paginate ? [...qParams, params.pageSize, offset] : qParams;
      const [rows] = await pool.query(
        `SELECT st.student_id AS student_code, st.full_name, c.name AS course_name, b.name AS batch_name,
                COUNT(sa.id) AS total_sessions,
                SUM(CASE WHEN sa.status IN ('Present','Late') THEN 1 ELSE 0 END) AS present_count,
                SUM(CASE WHEN sa.status = 'Absent' THEN 1 ELSE 0 END) AS absent_count,
                ROUND((SUM(CASE WHEN sa.status IN ('Present','Late') THEN 1 ELSE 0 END) * 100.0) / NULLIF(COUNT(sa.id), 0), 1) AS attendance_pct
         FROM student_attendance sa
         INNER JOIN students st ON st.id = sa.student_id
         INNER JOIN batches b ON b.id = sa.batch_id
         INNER JOIN courses c ON c.id = b.course_id
         ${where}
         GROUP BY st.id, st.student_id, st.full_name, c.name, b.name
         ORDER BY attendance_pct ASC
         ${limitClause}`,
        execParams
      );
      return {
        ok: true,
        rows: rows as Array<Record<string, unknown>>,
        total: Number(cnt.total),
        page: params.page,
        pageSize: params.pageSize,
      };
    }

    const [[cnt]] = (await pool.query(
      `SELECT COUNT(*) AS total
       FROM student_attendance sa
       INNER JOIN students st ON st.id = sa.student_id
       INNER JOIN batches b ON b.id = sa.batch_id
       ${where}`,
      qParams
    )) as [Array<{ total: number }>, unknown];

    const execParams = paginate ? [...qParams, params.pageSize, offset] : qParams;
    const [rows] = await pool.query(
      `SELECT sa.attendance_date, st.student_id AS student_code, st.full_name,
              c.name AS course_name, b.name AS batch_name, sa.status, sa.remarks
       FROM student_attendance sa
       INNER JOIN students st ON st.id = sa.student_id
       INNER JOIN batches b ON b.id = sa.batch_id
       INNER JOIN courses c ON c.id = b.course_id
       ${where}
       ORDER BY sa.attendance_date DESC, st.full_name ASC
       ${limitClause}`,
      execParams
    );
    return {
      ok: true,
      rows: rows as Array<Record<string, unknown>>,
      total: Number(cnt.total),
      page: params.page,
      pageSize: params.pageSize,
    };
  }

  // C. FEE REPORTS (Admin / permitted only)
  if (params.category === 'fee') {
    if (params.subType === 'receipts' || params.subType === 'collection') {
      const conds = ["fp.status = 'Completed'"];
      const qParams: unknown[] = [];
      if (params.courseId) {
        conds.push('sfa.course_id = ?');
        qParams.push(params.courseId);
      }
      if (params.batchId) {
        conds.push('sfa.batch_id = ?');
        qParams.push(params.batchId);
      }
      if (params.studentId) {
        conds.push('fp.student_id = ?');
        qParams.push(params.studentId);
      }
      if (params.dateFrom) {
        conds.push('fp.payment_date >= ?');
        qParams.push(params.dateFrom);
      }
      if (params.dateTo) {
        conds.push('fp.payment_date <= ?');
        qParams.push(params.dateTo);
      }

      const where = `WHERE ${conds.join(' AND ')}`;
      const [[cnt]] = (await pool.query(
        `SELECT COUNT(*) AS total
         FROM fee_payments fp
         INNER JOIN student_fee_accounts sfa ON sfa.id = fp.fee_account_id
         ${where}`,
        qParams
      )) as [Array<{ total: number }>, unknown];

      const execParams = paginate ? [...qParams, params.pageSize, offset] : qParams;
      const [rows] = await pool.query(
        `SELECT fp.payment_date, fr.receipt_number, st.student_id AS student_code,
                st.full_name, c.name AS course_name, b.name AS batch_name,
                fp.amount, fp.payment_method, fp.transaction_ref, fr.status AS receipt_status
         FROM fee_payments fp
         INNER JOIN fee_receipts fr ON fr.payment_id = fp.id
         INNER JOIN student_fee_accounts sfa ON sfa.id = fp.fee_account_id
         INNER JOIN students st ON st.id = fp.student_id
         INNER JOIN courses c ON c.id = sfa.course_id
         INNER JOIN batches b ON b.id = sfa.batch_id
         ${where}
         ORDER BY fp.payment_date DESC, fp.id DESC
         ${limitClause}`,
        execParams
      );
      return {
        ok: true,
        rows: rows as Array<Record<string, unknown>>,
        total: Number(cnt.total),
        page: params.page,
        pageSize: params.pageSize,
      };
    }

    const conds = ['st.deleted_at IS NULL'];
    const qParams: unknown[] = [];
    if (params.courseId) {
      conds.push('sfa.course_id = ?');
      qParams.push(params.courseId);
    }
    if (params.batchId) {
      conds.push('sfa.batch_id = ?');
      qParams.push(params.batchId);
    }
    if (params.studentId) {
      conds.push('sfa.student_id = ?');
      qParams.push(params.studentId);
    }
    if (params.paymentStatus) {
      conds.push('sfa.status = ?');
      qParams.push(params.paymentStatus);
    }
    if (params.subType === 'pending') {
      conds.push('sfa.remaining_balance > 0');
    }

    const where = `WHERE ${conds.join(' AND ')}`;
    const [[cnt]] = (await pool.query(
      `SELECT COUNT(*) AS total
       FROM student_fee_accounts sfa
       INNER JOIN students st ON st.id = sfa.student_id
       ${where}`,
      qParams
    )) as [Array<{ total: number }>, unknown];

    const execParams = paginate ? [...qParams, params.pageSize, offset] : qParams;
    const [rows] = await pool.query(
      `SELECT st.student_id AS student_code, st.full_name, c.name AS course_name, b.name AS batch_name,
              sfa.gross_fee, sfa.concession_amount, sfa.net_payable, sfa.total_paid, sfa.remaining_balance, sfa.status
       FROM student_fee_accounts sfa
       INNER JOIN students st ON st.id = sfa.student_id
       INNER JOIN courses c ON c.id = sfa.course_id
       INNER JOIN batches b ON b.id = sfa.batch_id
       ${where}
       ORDER BY sfa.remaining_balance DESC
       ${limitClause}`,
      execParams
    );
    return {
      ok: true,
      rows: rows as Array<Record<string, unknown>>,
      total: Number(cnt.total),
      page: params.page,
      pageSize: params.pageSize,
    };
  }

  // D & E. EXAMINATION & PERFORMANCE ANALYTICS REPORTS
  const conds = ['st.deleted_at IS NULL'];
  const qParams: unknown[] = [];

  if (isTeacher) {
    conds.push(teacherBatchScope('rs.batch_id'));
    qParams.push(user.id);
  }
  if (params.examId) {
    conds.push('rs.exam_id = ?');
    qParams.push(params.examId);
  }
  if (params.courseId) {
    conds.push('rs.course_id = ?');
    qParams.push(params.courseId);
  }
  if (params.batchId) {
    conds.push('rs.batch_id = ?');
    qParams.push(params.batchId);
  }
  if (params.studentId) {
    conds.push('rs.student_id = ?');
    qParams.push(params.studentId);
  }
  if (params.dateFrom) {
    conds.push('ex.start_date >= ?');
    qParams.push(params.dateFrom);
  }
  if (params.dateTo) {
    conds.push('ex.start_date <= ?');
    qParams.push(params.dateTo);
  }
  if (params.subType === 'support') {
    conds.push("(rs.percentage < 50 OR rs.result_status = 'Fail')");
  } else if (params.subType === 'absent') {
    conds.push("rs.result_status = 'Absent'");
  }

  const where = `WHERE ${conds.join(' AND ')}`;
  const [[cnt]] = (await pool.query(
    `SELECT COUNT(*) AS total
     FROM result_summaries rs
     INNER JOIN exams ex ON ex.id = rs.exam_id
     INNER JOIN students st ON st.id = rs.student_id
     ${where}`,
    qParams
  )) as [Array<{ total: number }>, unknown];

  const execParams = paginate ? [...qParams, params.pageSize, offset] : qParams;
  const [rows] = await pool.query(
    `SELECT ex.exam_code, ex.title AS exam_title, ex.start_date,
            st.student_id AS student_code, st.full_name,
            c.name AS course_name, b.name AS batch_name,
            rs.total_obtained, rs.total_max, rs.percentage, rs.grade,
            rs.result_status, rs.batch_rank, rs.course_rank
     FROM result_summaries rs
     INNER JOIN exams ex ON ex.id = rs.exam_id
     INNER JOIN students st ON st.id = rs.student_id
     INNER JOIN courses c ON c.id = rs.course_id
     LEFT JOIN batches b ON b.id = rs.batch_id
     ${where}
     ORDER BY ex.start_date DESC, COALESCE(rs.course_rank, 999999) ASC
     ${limitClause}`,
    execParams
  );

  return {
    ok: true,
    rows: rows as Array<Record<string, unknown>>,
    total: Number(cnt.total),
    page: params.page,
    pageSize: params.pageSize,
  };
}

imsCentralReportsRouter.get('/', requireRole('ADMIN', 'TEACHER'), async (req, res, next) => {
  try {
    const params = parseReportParams(req.query);
    const result = await runCentralReport(
      params,
      { id: req.user!.id, role: req.user!.role, permissions: req.userPermissions ?? [] },
      true
    );
    if (!result.ok) {
      sendError(res, result.status, result.message, result.code);
      return;
    }
    sendSuccess(res, result);
  } catch (err) {
    next(err);
  }
});

imsCentralReportsRouter.get('/export/csv', requireRole('ADMIN', 'TEACHER'), async (req, res, next) => {
  try {
    const params = parseReportParams(req.query);
    const result = await runCentralReport(
      params,
      { id: req.user!.id, role: req.user!.role, permissions: req.userPermissions ?? [] },
      false
    );
    if (!result.ok) {
      sendError(res, result.status, result.message, result.code);
      return;
    }

    const filename = `tzp-${params.category}-${params.subType}-report.csv`;
    if (result.rows.length === 0) {
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
      res.send('\uFEFFNo matching records found\n');
      return;
    }

    const headers = Object.keys(result.rows[0]);
    const esc = (v: unknown) => {
      let s = String(v ?? '');
      if (/^[=+\-@\t\r]/.test(s) && !/^-\d+(\.\d+)?$/.test(s)) {
        s = `'${s}`;
      }
      return `"${s.replace(/"/g, '""')}"`;
    };
    const csv = [
      headers.join(','),
      ...result.rows.map((r) => headers.map((h) => esc(r[h])).join(',')),
    ].join('\r\n');

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send('\uFEFF' + csv);
  } catch (err) {
    next(err);
  }
});
