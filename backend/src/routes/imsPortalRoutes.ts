import { Router } from 'express';
import { pool } from '../config/db.js';
import { requireAuth, requireCsrf, requireRole } from '../middleware/auth.js';
import { sendError, sendSuccess } from '../utils/errors.js';

export const imsPortalRouter = Router();

imsPortalRouter.use(requireAuth);
imsPortalRouter.use(requireCsrf);

// Teacher Overview & Assigned Batches (Phase 2)
imsPortalRouter.get('/teacher/overview', requireRole('TEACHER', 'ADMIN'), async (req, res, next) => {
  try {
    const [batches] = await pool.query(
      `SELECT b.id, b.batch_code, b.name, b.timing_label, b.days_of_week, b.status,
              c.name AS course_name,
              (SELECT COUNT(*) FROM enrolments e WHERE e.batch_id = b.id AND e.status = 'active') AS student_count
       FROM batch_teachers bt
       INNER JOIN teachers t ON t.id = bt.teacher_id
       INNER JOIN batches b ON b.id = bt.batch_id
       INNER JOIN courses c ON c.id = b.course_id
       WHERE t.user_id = ? AND b.deleted_at IS NULL
       ORDER BY b.status = 'active' DESC, b.name ASC`,
      [req.user!.id]
    );

    const [announcements] = await pool.query(
      `SELECT id, title, message, target_audience, starts_at, ends_at, created_at
       FROM announcements
       WHERE is_published = 1
         AND target_audience IN ('ALL', 'TEACHER')
         AND (starts_at IS NULL OR starts_at <= NOW())
         AND (ends_at IS NULL OR ends_at >= NOW())
       ORDER BY display_order ASC, created_at DESC
       LIMIT 10`
    );

    sendSuccess(res, {
      user: req.user,
      permissions: req.userPermissions ?? [],
      assignedBatches: batches,
      announcements,
    });
  } catch (err) {
    next(err);
  }
});

// Student Self-Only Overview & Profile (Phase 2)
imsPortalRouter.get('/student/overview', requireRole('STUDENT', 'ADMIN'), async (req, res, next) => {
  try {
    const [studentRows] = await pool.query(
      `SELECT * FROM students WHERE user_id = ? AND deleted_at IS NULL LIMIT 1`,
      [req.user!.id]
    );
    const student = (studentRows as Array<{ id: number }>)[0] ?? null;

    let enrolments: unknown[] = [];
    if (student) {
      const [enrRows] = await pool.query(
        `SELECT e.id, e.enrolment_date, e.status, c.name AS course_name, c.category,
                b.name AS batch_name, b.batch_code, b.timing_label, b.days_of_week
         FROM enrolments e
         INNER JOIN courses c ON c.id = e.course_id
         INNER JOIN batches b ON b.id = e.batch_id
         WHERE e.student_id = ?
         ORDER BY e.status = 'active' DESC, e.created_at DESC`,
        [student.id]
      );
      enrolments = enrRows as unknown[];
    }

    const [announcements] = await pool.query(
      `SELECT id, title, message, target_audience, starts_at, ends_at, created_at
       FROM announcements
       WHERE is_published = 1
         AND target_audience IN ('ALL', 'STUDENT')
         AND (starts_at IS NULL OR starts_at <= NOW())
         AND (ends_at IS NULL OR ends_at >= NOW())
       ORDER BY display_order ASC, created_at DESC
       LIMIT 10`
    );

    sendSuccess(res, {
      user: req.user,
      permissions: req.userPermissions ?? [],
      studentProfile: student,
      enrolments,
      announcements,
    });
  } catch (err) {
    next(err);
  }
});

// Parent Overview with Linked Children List (Phase 2 — Strict Backend Isolation)
imsPortalRouter.get('/parent/overview', requireRole('PARENT', 'ADMIN'), async (req, res, next) => {
  try {
    const [children] = await pool.query(
      `SELECT s.id AS student_db_id, s.student_id, s.full_name, s.photo_url, s.status,
              s.admission_date, ps.relationship, ps.is_primary_guardian
       FROM parents p
       INNER JOIN parent_students ps ON ps.parent_id = p.id AND ps.is_active = 1
       INNER JOIN students s ON s.id = ps.student_id AND s.deleted_at IS NULL
       WHERE p.user_id = ? AND p.deleted_at IS NULL AND p.is_active = 1
       ORDER BY ps.is_primary_guardian DESC, s.full_name ASC`,
      [req.user!.id]
    );

    const [announcements] = await pool.query(
      `SELECT id, title, message, target_audience, starts_at, ends_at, created_at
       FROM announcements
       WHERE is_published = 1
         AND target_audience IN ('ALL', 'PARENT')
         AND (starts_at IS NULL OR starts_at <= NOW())
         AND (ends_at IS NULL OR ends_at >= NOW())
       ORDER BY display_order ASC, created_at DESC
       LIMIT 10`
    );

    sendSuccess(res, {
      user: req.user,
      permissions: req.userPermissions ?? [],
      linkedChildren: children,
      announcements,
    });
  } catch (err) {
    next(err);
  }
});

// Parent Child-Specific Record Endpoint (Enforces Backend Parent-Child Verification!)
imsPortalRouter.get(
  '/parent/children/:studentId',
  requireRole('PARENT', 'ADMIN'),
  async (req, res, next) => {
    try {
      const studentDbId = Number(req.params.studentId);
      if (!Number.isInteger(studentDbId) || studentDbId <= 0) {
        sendError(res, 400, 'Invalid student ID.', 'INVALID_ID');
        return;
      }

      if (req.user!.role === 'PARENT') {
        const [linkRows] = await pool.query(
          `SELECT ps.id
           FROM parents p
           INNER JOIN parent_students ps ON ps.parent_id = p.id AND ps.is_active = 1
           WHERE p.user_id = ? AND p.deleted_at IS NULL AND p.is_active = 1 AND ps.student_id = ?
           LIMIT 1`,
          [req.user!.id, studentDbId]
        );
        if ((linkRows as Array<unknown>).length === 0) {
          sendError(
            res,
            403,
            'Access denied. This student is not linked to your parent account.',
            'FORBIDDEN_UNLINKED_STUDENT'
          );
          return;
        }
      }

      const [studentRows] = await pool.query(
        `SELECT id, student_id, full_name, date_of_birth, gender, mobile, address,
                father_guardian_name, mother_name, guardian_mobile, school_or_board,
                admission_date, photo_url, status
         FROM students
         WHERE id = ? AND deleted_at IS NULL LIMIT 1`,
        [studentDbId]
      );
      const student = (studentRows as Array<Record<string, unknown>>)[0];
      if (!student) {
        sendError(res, 404, 'Student not found.', 'NOT_FOUND');
        return;
      }

      const [enrolments] = await pool.query(
        `SELECT e.id, e.enrolment_date, e.status, c.name AS course_name, c.category,
                b.name AS batch_name, b.batch_code, b.timing_label, b.days_of_week
         FROM enrolments e
         INNER JOIN courses c ON c.id = e.course_id
         INNER JOIN batches b ON b.id = e.batch_id
         WHERE e.student_id = ?
         ORDER BY e.status = 'active' DESC, e.created_at DESC`,
        [studentDbId]
      );

      sendSuccess(res, { student, enrolments });
    } catch (err) {
      next(err);
    }
  }
);

async function fetchStudentAttendanceSummary(studentDbId: number, month: string) {
  const [history] = await pool.query(
    `SELECT sa.id, sa.attendance_date, sa.status, sa.remarks,
            b.name AS batch_name, c.name AS course_name, s.period_number
     FROM student_attendance sa
     INNER JOIN attendance_sessions s ON s.id = sa.session_id
     INNER JOIN batches b ON b.id = sa.batch_id
     INNER JOIN courses c ON c.id = b.course_id
     WHERE sa.student_id = ? AND DATE_FORMAT(sa.attendance_date, '%Y-%m') = ?
     ORDER BY sa.attendance_date DESC, s.period_number ASC`,
    [studentDbId, month]
  );

  const rows = history as Array<{
    attendance_date: string;
    status: string;
    batch_name: string;
    course_name: string;
  }>;

  let present = 0;
  let late = 0;
  let absent = 0;
  let leave = 0;
  const absentDates: string[] = [];

  for (const r of rows) {
    if (r.status === 'Present') present += 1;
    else if (r.status === 'Late') late += 1;
    else if (r.status === 'Absent') {
      absent += 1;
      absentDates.push(String(r.attendance_date).slice(0, 10));
    } else if (r.status === 'Leave') leave += 1;
  }

  const workingTotal = present + late + absent + leave;
  const percentage = workingTotal > 0 ? Math.round(((present + late) / workingTotal) * 1000) / 10 : 0;

  return {
    month,
    summary: {
      totalSessions: rows.length,
      present,
      late,
      absent,
      leave,
      attendancePercentage: percentage,
    },
    absentDates: Array.from(new Set(absentDates)),
    history: rows,
  };
}

// Student Self-Only Attendance (Phase 3A — Read-Only)
imsPortalRouter.get('/student/attendance', requireRole('STUDENT', 'ADMIN'), async (req, res, next) => {
  try {
    const month =
      typeof req.query.month === 'string' && /^\d{4}-\d{2}$/.test(req.query.month)
        ? req.query.month
        : new Date().toISOString().slice(0, 7);

    const [studentRows] = await pool.query(
      `SELECT id FROM students WHERE user_id = ? AND deleted_at IS NULL LIMIT 1`,
      [req.user!.id]
    );
    const student = (studentRows as Array<{ id: number }>)[0];
    if (!student) {
      sendSuccess(res, {
        month,
        summary: { totalSessions: 0, present: 0, late: 0, absent: 0, leave: 0, attendancePercentage: 0 },
        absentDates: [],
        history: [],
      });
      return;
    }

    const data = await fetchStudentAttendanceSummary(student.id, month);
    sendSuccess(res, data);
  } catch (err) {
    next(err);
  }
});

// Parent Linked-Child Attendance (Phase 3A — Strict Backend Isolation)
imsPortalRouter.get(
  '/parent/children/:studentId/attendance',
  requireRole('PARENT', 'ADMIN'),
  async (req, res, next) => {
    try {
      const studentDbId = Number(req.params.studentId);
      if (!Number.isInteger(studentDbId) || studentDbId <= 0) {
        sendError(res, 400, 'Invalid student ID.', 'INVALID_ID');
        return;
      }

      if (req.user!.role === 'PARENT') {
        const [linkRows] = await pool.query(
          `SELECT ps.id
           FROM parents p
           INNER JOIN parent_students ps ON ps.parent_id = p.id AND ps.is_active = 1
           WHERE p.user_id = ? AND p.deleted_at IS NULL AND p.is_active = 1 AND ps.student_id = ?
           LIMIT 1`,
          [req.user!.id, studentDbId]
        );
        if ((linkRows as Array<unknown>).length === 0) {
          sendError(
            res,
            403,
            'Access denied. This student is not linked to your parent account.',
            'FORBIDDEN_UNLINKED_STUDENT'
          );
          return;
        }
      }

      const month =
        typeof req.query.month === 'string' && /^\d{4}-\d{2}$/.test(req.query.month)
          ? req.query.month
          : new Date().toISOString().slice(0, 7);

      const data = await fetchStudentAttendanceSummary(studentDbId, month);
      sendSuccess(res, data);
    } catch (err) {
      next(err);
    }
  }
);

// Teacher Timetable (Phase 3B — Assigned Published Classes)
imsPortalRouter.get('/teacher/timetable', requireRole('TEACHER', 'ADMIN'), async (req, res, next) => {
  try {
    const [entries] = await pool.query(
      `SELECT te.*, b.name AS batch_name, b.batch_code, c.name AS course_name,
              s.name AS subject_name, t.full_name AS teacher_name
       FROM timetable_entries te
       INNER JOIN teachers t ON t.id = te.teacher_id
       INNER JOIN batches b ON b.id = te.batch_id AND b.deleted_at IS NULL
       INNER JOIN courses c ON c.id = te.course_id
       LEFT JOIN subjects s ON s.id = te.subject_id
       WHERE t.user_id = ? AND te.is_published = 1 AND te.is_break = 0
       ORDER BY FIELD(te.day_of_week, 'Mon','Tue','Wed','Thu','Fri','Sat','Sun'), te.start_time ASC`,
      [req.user!.id]
    );
    sendSuccess(res, { entries });
  } catch (err) {
    next(err);
  }
});

async function fetchStudentTimetable(studentDbId: number) {
  const [entries] = await pool.query(
    `SELECT te.*, b.name AS batch_name, b.batch_code, c.name AS course_name,
            s.name AS subject_name, t.full_name AS teacher_name
     FROM timetable_entries te
     INNER JOIN enrolments e ON e.batch_id = te.batch_id AND e.student_id = ? AND e.status = 'active'
     INNER JOIN batches b ON b.id = te.batch_id AND b.deleted_at IS NULL
     INNER JOIN courses c ON c.id = te.course_id
     LEFT JOIN subjects s ON s.id = te.subject_id
     LEFT JOIN teachers t ON t.id = te.teacher_id
     WHERE te.is_published = 1
     ORDER BY FIELD(te.day_of_week, 'Mon','Tue','Wed','Thu','Fri','Sat','Sun'), te.start_time ASC`,
    [studentDbId]
  );
  return entries;
}

// Student Timetable (Phase 3B — Enrolled Batches Only)
imsPortalRouter.get('/student/timetable', requireRole('STUDENT', 'ADMIN'), async (req, res, next) => {
  try {
    const [studentRows] = await pool.query(
      `SELECT id FROM students WHERE user_id = ? AND deleted_at IS NULL LIMIT 1`,
      [req.user!.id]
    );
    const student = (studentRows as Array<{ id: number }>)[0];
    if (!student) {
      sendSuccess(res, { entries: [] });
      return;
    }
    const entries = await fetchStudentTimetable(student.id);
    sendSuccess(res, { entries });
  } catch (err) {
    next(err);
  }
});

// Parent Linked-Child Timetable (Phase 3B — Strict Backend Isolation)
imsPortalRouter.get(
  '/parent/children/:studentId/timetable',
  requireRole('PARENT', 'ADMIN'),
  async (req, res, next) => {
    try {
      const studentDbId = Number(req.params.studentId);
      if (!Number.isInteger(studentDbId) || studentDbId <= 0) {
        sendError(res, 400, 'Invalid student ID.', 'INVALID_ID');
        return;
      }

      if (req.user!.role === 'PARENT') {
        const [linkRows] = await pool.query(
          `SELECT ps.id
           FROM parents p
           INNER JOIN parent_students ps ON ps.parent_id = p.id AND ps.is_active = 1
           WHERE p.user_id = ? AND p.deleted_at IS NULL AND p.is_active = 1 AND ps.student_id = ?
           LIMIT 1`,
          [req.user!.id, studentDbId]
        );
        if ((linkRows as Array<unknown>).length === 0) {
          sendError(
            res,
            403,
            'Access denied. This student is not linked to your parent account.',
            'FORBIDDEN_UNLINKED_STUDENT'
          );
          return;
        }
      }

      const entries = await fetchStudentTimetable(studentDbId);
      sendSuccess(res, { entries });
    } catch (err) {
      next(err);
    }
  }
);

async function fetchStudentFeeBundle(studentDbId: number) {
  const [accounts] = await pool.query(
    `SELECT sfa.*, c.name AS course_name, b.name AS batch_name
     FROM student_fee_accounts sfa
     INNER JOIN courses c ON c.id = sfa.course_id
     INNER JOIN batches b ON b.id = sfa.batch_id
     WHERE sfa.student_id = ?
     ORDER BY sfa.created_at DESC`,
    [studentDbId]
  );

  const [installments] = await pool.query(
    `SELECT fi.*, c.name AS course_name
     FROM fee_installments fi
     INNER JOIN student_fee_accounts sfa ON sfa.id = fi.fee_account_id
     INNER JOIN courses c ON c.id = sfa.course_id
     WHERE sfa.student_id = ?
     ORDER BY fi.due_date ASC, fi.installment_number ASC`,
    [studentDbId]
  );

  const [receipts] = await pool.query(
    `SELECT fr.*, c.name AS course_name, b.name AS batch_name, fp.transaction_ref,
            st.student_id AS student_code, st.full_name AS student_name, st.father_guardian_name,
            u.full_name AS issued_by_name
     FROM fee_receipts fr
     INNER JOIN fee_payments fp ON fp.id = fr.payment_id
     INNER JOIN student_fee_accounts sfa ON sfa.id = fr.fee_account_id
     INNER JOIN students st ON st.id = fr.student_id
     INNER JOIN courses c ON c.id = sfa.course_id
     INNER JOIN batches b ON b.id = sfa.batch_id
     INNER JOIN users u ON u.id = fr.issued_by
     WHERE fr.student_id = ? AND fr.status != 'Cancelled' AND fp.status != 'Cancelled'
     ORDER BY fr.payment_date DESC, fr.id DESC`,
    [studentDbId]
  );

  const [contactRows] = await pool.query(`SELECT * FROM contact_settings WHERE id = 1 LIMIT 1`);

  return {
    accounts,
    installments,
    receipts,
    institute: (contactRows as Array<unknown>)[0] ?? null,
  };
}

// Student Self-Only Fees & Receipts (Phase 3C — Read-Only)
imsPortalRouter.get('/student/fees', requireRole('STUDENT', 'ADMIN'), async (req, res, next) => {
  try {
    const [studentRows] = await pool.query(
      `SELECT id FROM students WHERE user_id = ? AND deleted_at IS NULL LIMIT 1`,
      [req.user!.id]
    );
    const student = (studentRows as Array<{ id: number }>)[0];
    if (!student) {
      sendSuccess(res, { accounts: [], installments: [], receipts: [], institute: null });
      return;
    }
    const bundle = await fetchStudentFeeBundle(student.id);
    sendSuccess(res, bundle);
  } catch (err) {
    next(err);
  }
});

// Parent Linked-Child Fees & Receipts (Phase 3C — Strict Backend Isolation)
imsPortalRouter.get(
  '/parent/children/:studentId/fees',
  requireRole('PARENT', 'ADMIN'),
  async (req, res, next) => {
    try {
      const studentDbId = Number(req.params.studentId);
      if (!Number.isInteger(studentDbId) || studentDbId <= 0) {
        sendError(res, 400, 'Invalid student ID.', 'INVALID_ID');
        return;
      }

      if (req.user!.role === 'PARENT') {
        const [linkRows] = await pool.query(
          `SELECT ps.id
           FROM parents p
           INNER JOIN parent_students ps ON ps.parent_id = p.id AND ps.is_active = 1
           WHERE p.user_id = ? AND p.deleted_at IS NULL AND p.is_active = 1 AND ps.student_id = ?
           LIMIT 1`,
          [req.user!.id, studentDbId]
        );
        if ((linkRows as Array<unknown>).length === 0) {
          sendError(
            res,
            403,
            'Access denied. This student is not linked to your parent account.',
            'FORBIDDEN_UNLINKED_STUDENT'
          );
          return;
        }
      }

      const bundle = await fetchStudentFeeBundle(studentDbId);
      sendSuccess(res, bundle);
    } catch (err) {
      next(err);
    }
  }
);

import { validateBody } from '../middleware/validate.js';
import { autosaveAnswerSchema } from '../validators/imsPhase4aSchemas.js';
import { runObjectiveAutoEvaluation } from '../services/examEvaluationService.js';

async function getStudentDbIdForUser(userId: number): Promise<number | null> {
  const [rows] = await pool.query(
    `SELECT id FROM students WHERE user_id = ? AND deleted_at IS NULL LIMIT 1`,
    [userId]
  );
  return (rows as Array<{ id: number }>)[0]?.id ?? null;
}

// Student Assigned & Eligible Exams (Phase 4A — Never exposes answer keys)
imsPortalRouter.get('/student/exams', requireRole('STUDENT', 'ADMIN'), async (req, res, next) => {
  try {
    const studentId = await getStudentDbIdForUser(req.user!.id);
    if (!studentId) {
      sendSuccess(res, { exams: [] });
      return;
    }

    const [rows] = await pool.query(
      `SELECT DISTINCT ex.id, ex.exam_code, ex.title, ex.category, ex.test_mode,
              ex.start_date, ex.start_time, ex.end_date, ex.duration_minutes,
              ex.total_marks, ex.passing_marks, ex.instructions, ex.status, ex.results_published,
              c.name AS course_name, b.name AS batch_name,
              ea.id AS attempt_id, ea.status AS attempt_status,
              ea.started_at, ea.expires_at, ea.submitted_at,
              CASE WHEN ex.results_published = 1 THEN ea.total_score ELSE NULL END AS total_score
       FROM exams ex
       INNER JOIN courses c ON c.id = ex.course_id
       LEFT JOIN batches b ON b.id = ex.batch_id
       LEFT JOIN exam_assignments eas ON eas.exam_id = ex.id AND eas.student_id = ?
       LEFT JOIN enrolments enr ON enr.student_id = ? AND enr.status = 'active'
         AND (ex.batch_id IS NULL OR enr.batch_id = ex.batch_id) AND enr.course_id = ex.course_id
       LEFT JOIN exam_attempts ea ON ea.exam_id = ex.id AND ea.student_id = ?
       WHERE ex.status IN ('Scheduled', 'Active', 'Completed')
         AND (eas.id IS NOT NULL OR enr.id IS NOT NULL)
       ORDER BY ex.start_date DESC, ex.id DESC`,
      [studentId, studentId, studentId]
    );
    sendSuccess(res, { exams: rows });
  } catch (err) {
    next(err);
  }
});

// Start or Resume Online Exam (Server-side timer, refresh-safe, strips answers!)
imsPortalRouter.post(
  '/student/exams/:examId/start',
  requireRole('STUDENT'),
  async (req, res, next) => {
    try {
      const examId = Number(req.params.examId);
      const studentId = await getStudentDbIdForUser(req.user!.id);
      if (!studentId) {
        sendError(res, 404, 'Student profile not found.', 'NOT_FOUND');
        return;
      }

      const [examRows] = await pool.query(
        `SELECT * FROM exams WHERE id = ? AND test_mode = 'Online' AND status IN ('Active', 'Scheduled') LIMIT 1`,
        [examId]
      );
      const exam = (
        examRows as Array<{
          id: number;
          title: string;
          course_id: number;
          batch_id: number | null;
          duration_minutes: number;
          total_marks: string;
          instructions: string | null;
          paper_sets_count: number;
          shuffle_options: number;
        }>
      )[0];
      if (!exam) {
        sendError(res, 404, 'Online test is not active or does not exist.', 'EXAM_NOT_ACTIVE');
        return;
      }

      // Verify student eligibility
      const [eligible] = await pool.query(
        `SELECT 1 FROM exam_assignments WHERE exam_id = ? AND student_id = ?
         UNION
         SELECT 1 FROM enrolments WHERE student_id = ? AND course_id = ? AND status = 'active'
           AND (? IS NULL OR batch_id = ?)
         LIMIT 1`,
        [examId, studentId, studentId, exam.course_id, exam.batch_id, exam.batch_id]
      );
      if ((eligible as Array<unknown>).length === 0) {
        sendError(res, 403, 'You are not assigned to this examination.', 'FORBIDDEN');
        return;
      }

      // Check existing attempt
      const [attRows] = await pool.query(
        `SELECT * FROM exam_attempts WHERE exam_id = ? AND student_id = ? LIMIT 1`,
        [examId, studentId]
      );
      let attempt = (
        attRows as Array<{
          id: number;
          paper_set: string;
          started_at: Date;
          expires_at: Date;
          status: string;
        }>
      )[0];

      if (attempt && attempt.status !== 'InProgress') {
        sendError(res, 409, 'You have already submitted this examination.', 'ALREADY_SUBMITTED');
        return;
      }

      if (!attempt) {
        const sets = ['A', 'B', 'C'].slice(0, Math.max(1, exam.paper_sets_count));
        const chosenSet = sets[studentId % sets.length] || 'A';
        const now = new Date();
        const expires = new Date(now.getTime() + exam.duration_minutes * 60 * 1000);

        const [ins] = await pool.query(
          `INSERT INTO exam_attempts (exam_id, student_id, paper_set, started_at, expires_at, status)
           VALUES (?, ?, ?, ?, ?, 'InProgress')`,
          [examId, studentId, chosenSet, now, expires]
        );
        const attemptId = (ins as { insertId: number }).insertId;
        await pool.query(
          `INSERT INTO exam_activity_logs (exam_id, attempt_id, actor_user_id, event_type)
           VALUES (?, ?, ?, 'attempt_started')`,
          [examId, attemptId, req.user!.id]
        );
        attempt = {
          id: attemptId,
          paper_set: chosenSet,
          started_at: now,
          expires_at: expires,
          status: 'InProgress',
        };
      }

      const remainingSeconds = Math.max(
        0,
        Math.floor((new Date(attempt.expires_at).getTime() - Date.now()) / 1000)
      );

      // Load questions WITHOUT correct answers or explanations
      const [questions] = await pool.query(
        `SELECT eq.question_order, eq.marks, eq.negative_marks,
                qb.id AS question_id, qb.question_type, qb.title, qb.description, qb.image_url
         FROM exam_questions eq
         INNER JOIN question_bank qb ON qb.id = eq.question_id
         WHERE eq.exam_id = ? AND eq.paper_set = ?
         ORDER BY eq.question_order ASC`,
        [examId, attempt.paper_set]
      );

      const qIds = (questions as Array<{ question_id: number }>).map((q) => q.question_id);
      const optionsMap = new Map<number, Array<{ option_label: string; option_text: string }>>();
      if (qIds.length > 0) {
        const [optRows] = await pool.query(
          `SELECT question_id, option_label, option_text
           FROM question_options WHERE question_id IN (?) ORDER BY sort_order ASC`,
          [qIds]
        );
        for (const o of optRows as Array<{ question_id: number; option_label: string; option_text: string }>) {
          const list = optionsMap.get(o.question_id) ?? [];
          list.push({ option_label: o.option_label, option_text: o.option_text });
          optionsMap.set(o.question_id, list);
        }
      }

      const [savedRows] = await pool.query(
        `SELECT question_id, answer_json, is_marked_for_review FROM exam_answers WHERE attempt_id = ?`,
        [attempt.id]
      );
      const savedMap: Record<number, { answer: unknown; isMarkedForReview: boolean }> = {};
      for (const s of savedRows as Array<{
        question_id: number;
        answer_json: unknown;
        is_marked_for_review: number;
      }>) {
        let parsed = s.answer_json;
        if (typeof parsed === 'string') {
          try {
            parsed = JSON.parse(parsed);
          } catch {
            // keep string
          }
        }
        savedMap[s.question_id] = {
          answer: parsed,
          isMarkedForReview: s.is_marked_for_review === 1,
        };
      }

      sendSuccess(res, {
        attemptId: attempt.id,
        paperSet: attempt.paper_set,
        expiresAt: attempt.expires_at,
        remainingSeconds,
        exam: {
          id: exam.id,
          title: exam.title,
          durationMinutes: exam.duration_minutes,
          totalMarks: exam.total_marks,
          instructions: exam.instructions,
        },
        questions: (questions as Array<{ question_id: number }>).map((q) => ({
          ...q,
          options: optionsMap.get(q.question_id) ?? [],
        })),
        savedAnswers: savedMap,
      });
    } catch (err) {
      next(err);
    }
  }
);

// Autosave Answer (Enforces server-side timer!)
imsPortalRouter.put(
  '/student/attempts/:attemptId/answer',
  requireRole('STUDENT'),
  validateBody(autosaveAnswerSchema),
  async (req, res, next) => {
    try {
      const attemptId = Number(req.params.attemptId);
      const studentId = await getStudentDbIdForUser(req.user!.id);
      const { questionId, answer, isMarkedForReview } = req.body as {
        questionId: number;
        answer: unknown;
        isMarkedForReview: boolean;
      };

      const [rows] = await pool.query(
        `SELECT id, exam_id, expires_at, status FROM exam_attempts WHERE id = ? AND student_id = ? LIMIT 1`,
        [attemptId, studentId]
      );
      const attempt = (
        rows as Array<{ id: number; exam_id: number; expires_at: Date; status: string }>
      )[0];
      if (!attempt) {
        sendError(res, 404, 'Attempt not found.', 'NOT_FOUND');
        return;
      }
      if (attempt.status !== 'InProgress') {
        sendError(res, 409, 'Attempt has already been submitted.', 'ALREADY_SUBMITTED');
        return;
      }

      if (Date.now() > new Date(attempt.expires_at).getTime()) {
        await pool.query(
          `UPDATE exam_attempts SET status = 'AutoSubmitted', submitted_at = NOW() WHERE id = ?`,
          [attemptId]
        );
        await runObjectiveAutoEvaluation(attemptId);
        sendError(res, 409, 'Time expired. Your test has been auto-submitted.', 'TIME_EXPIRED');
        return;
      }

      await pool.query(
        `INSERT INTO exam_answers (attempt_id, question_id, answer_json, is_marked_for_review)
         VALUES (?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE answer_json = VALUES(answer_json), is_marked_for_review = VALUES(is_marked_for_review)`,
        [attemptId, questionId, answer !== null ? JSON.stringify(answer) : null, isMarkedForReview ? 1 : 0]
      );

      sendSuccess(res, { saved: true });
    } catch (err) {
      next(err);
    }
  }
);

// Submit Exam Attempt (Prevents duplicate submissions, runs auto-eval)
imsPortalRouter.post(
  '/student/attempts/:attemptId/submit',
  requireRole('STUDENT'),
  async (req, res, next) => {
    try {
      const attemptId = Number(req.params.attemptId);
      const studentId = await getStudentDbIdForUser(req.user!.id);

      const [rows] = await pool.query(
        `SELECT id, exam_id, expires_at, status FROM exam_attempts WHERE id = ? AND student_id = ? LIMIT 1`,
        [attemptId, studentId]
      );
      const attempt = (
        rows as Array<{ id: number; exam_id: number; expires_at: Date; status: string }>
      )[0];
      if (!attempt) {
        sendError(res, 404, 'Attempt not found.', 'NOT_FOUND');
        return;
      }
      if (attempt.status !== 'InProgress') {
        sendError(res, 409, 'Duplicate submission rejected. Already submitted.', 'ALREADY_SUBMITTED');
        return;
      }

      const isExpired = Date.now() > new Date(attempt.expires_at).getTime();
      const nextStatus = isExpired ? 'AutoSubmitted' : 'Submitted';

      await pool.query(
        `UPDATE exam_attempts SET status = ?, submitted_at = NOW() WHERE id = ?`,
        [nextStatus, attemptId]
      );

      const evalSummary = await runObjectiveAutoEvaluation(attemptId);
      if (!evalSummary.hasSubjective) {
        await pool.query(`UPDATE exam_attempts SET status = 'Evaluated' WHERE id = ?`, [attemptId]);
      }

      await pool.query(
        `INSERT INTO exam_activity_logs (exam_id, attempt_id, actor_user_id, event_type)
         VALUES (?, ?, ?, ?)`,
        [attempt.exam_id, attemptId, req.user!.id, isExpired ? 'auto_submitted' : 'submitted']
      );

      sendSuccess(res, { status: nextStatus, submittedAt: new Date().toISOString() });
    } catch (err) {
      next(err);
    }
  }
);

// Parent Linked-Child Exam Schedule & Released Results (Strict Backend Isolation)
imsPortalRouter.get(
  '/parent/children/:studentId/exams',
  requireRole('PARENT', 'ADMIN'),
  async (req, res, next) => {
    try {
      const studentDbId = Number(req.params.studentId);
      if (!Number.isInteger(studentDbId) || studentDbId <= 0) {
        sendError(res, 400, 'Invalid student ID.', 'INVALID_ID');
        return;
      }

      if (req.user!.role === 'PARENT') {
        const [linkRows] = await pool.query(
          `SELECT ps.id
           FROM parents p
           INNER JOIN parent_students ps ON ps.parent_id = p.id AND ps.is_active = 1
           WHERE p.user_id = ? AND p.deleted_at IS NULL AND p.is_active = 1 AND ps.student_id = ?
           LIMIT 1`,
          [req.user!.id, studentDbId]
        );
        if ((linkRows as Array<unknown>).length === 0) {
          sendError(
            res,
            403,
            'Access denied. This student is not linked to your parent account.',
            'FORBIDDEN_UNLINKED_STUDENT'
          );
          return;
        }
      }

      const [exams] = await pool.query(
        `SELECT DISTINCT ex.id, ex.exam_code, ex.title, ex.category, ex.test_mode,
                ex.start_date, ex.start_time, ex.total_marks, ex.passing_marks, ex.status,
                ex.results_published, c.name AS course_name,
                ea.status AS attempt_status,
                CASE WHEN ex.results_published = 1 THEN ea.total_score ELSE NULL END AS total_score
         FROM exams ex
         INNER JOIN courses c ON c.id = ex.course_id
         LEFT JOIN exam_assignments eas ON eas.exam_id = ex.id AND eas.student_id = ?
         LEFT JOIN enrolments enr ON enr.student_id = ? AND enr.status = 'active'
           AND (ex.batch_id IS NULL OR enr.batch_id = ex.batch_id) AND enr.course_id = ex.course_id
         LEFT JOIN exam_attempts ea ON ea.exam_id = ex.id AND ea.student_id = ?
         WHERE ex.status IN ('Scheduled', 'Active', 'Completed')
           AND (eas.id IS NOT NULL OR enr.id IS NOT NULL)
         ORDER BY ex.start_date DESC`,
        [studentDbId, studentDbId, studentDbId]
      );

      sendSuccess(res, { exams });
    } catch (err) {
      next(err);
    }
  }
);

async function fetchStudentPublishedResults(studentDbId: number) {
  const [summaries] = await pool.query(
    `SELECT rs.*, ex.title AS exam_title, ex.exam_code, ex.start_date,
            st.student_id AS student_code, st.full_name AS student_name, st.father_guardian_name,
            c.name AS course_name, b.name AS batch_name
     FROM result_summaries rs
     INNER JOIN exams ex ON ex.id = rs.exam_id
     INNER JOIN students st ON st.id = rs.student_id
     INNER JOIN courses c ON c.id = rs.course_id
     LEFT JOIN batches b ON b.id = rs.batch_id
     WHERE rs.student_id = ? AND rs.is_published = 1
     ORDER BY ex.start_date DESC, rs.id DESC`,
    [studentDbId]
  );

  const examIds = (summaries as Array<{ exam_id: number }>).map((s) => s.exam_id);
  const marksByExam = new Map<number, unknown[]>();
  if (examIds.length > 0) {
    const [marks] = await pool.query(
      `SELECT em.*, COALESCE(s.name, 'Overall / Combined') AS subject_name
       FROM exam_marks em
       LEFT JOIN subjects s ON s.id = em.subject_id
       WHERE em.student_id = ? AND em.exam_id IN (?)`,
      [studentDbId, examIds]
    );
    for (const m of marks as Array<{ exam_id: number }>) {
      const list = marksByExam.get(m.exam_id) ?? [];
      list.push(m);
      marksByExam.set(m.exam_id, list);
    }
  }

  const [tplRows] = await pool.query(`SELECT * FROM report_card_templates WHERE is_default = 1 LIMIT 1`);
  const [contactRows] = await pool.query(`SELECT * FROM contact_settings WHERE id = 1 LIMIT 1`);

  return {
    results: (summaries as Array<{ exam_id: number }>).map((s) => ({
      ...s,
      subjects: marksByExam.get(s.exam_id) ?? [],
    })),
    template: (tplRows as Array<unknown>)[0] ?? null,
    institute: (contactRows as Array<unknown>)[0] ?? null,
  };
}

// Student Published Results & Report Cards (Phase 4B — Read-Only)
imsPortalRouter.get('/student/results', requireRole('STUDENT', 'ADMIN'), async (req, res, next) => {
  try {
    const studentId = await getStudentDbIdForUser(req.user!.id);
    if (!studentId) {
      sendSuccess(res, { results: [], template: null, institute: null });
      return;
    }
    const bundle = await fetchStudentPublishedResults(studentId);
    sendSuccess(res, bundle);
  } catch (err) {
    next(err);
  }
});

// Parent Linked-Child Published Results & Report Cards (Phase 4B — Strict Isolation)
imsPortalRouter.get(
  '/parent/children/:studentId/results',
  requireRole('PARENT', 'ADMIN'),
  async (req, res, next) => {
    try {
      const studentDbId = Number(req.params.studentId);
      if (!Number.isInteger(studentDbId) || studentDbId <= 0) {
        sendError(res, 400, 'Invalid student ID.', 'INVALID_ID');
        return;
      }

      if (req.user!.role === 'PARENT') {
        const [linkRows] = await pool.query(
          `SELECT ps.id
           FROM parents p
           INNER JOIN parent_students ps ON ps.parent_id = p.id AND ps.is_active = 1
           WHERE p.user_id = ? AND p.deleted_at IS NULL AND p.is_active = 1 AND ps.student_id = ?
           LIMIT 1`,
          [req.user!.id, studentDbId]
        );
        if ((linkRows as Array<unknown>).length === 0) {
          sendError(
            res,
            403,
            'Access denied. This student is not linked to your parent account.',
            'FORBIDDEN_UNLINKED_STUDENT'
          );
          return;
        }
      }

      const bundle = await fetchStudentPublishedResults(studentDbId);
      sendSuccess(res, bundle);
    } catch (err) {
      next(err);
    }
  }
);

import { getStudentPerformanceAnalytics } from '../services/analyticsService.js';

// Student Performance Analytics (Phase 4C — Published Results Only, Self-Only)
imsPortalRouter.get('/student/analytics', requireRole('STUDENT', 'ADMIN'), async (req, res, next) => {
  try {
    const studentId = await getStudentDbIdForUser(req.user!.id);
    if (!studentId) {
      sendSuccess(res, {
        student: null,
        overview: {
          totalExams: 0,
          averagePercentage: 0,
          highestPercentage: 0,
          lowestPercentage: 0,
          passCount: 0,
          failCount: 0,
          absentCount: 0,
          trendStatus: 'insufficient_data',
          trendDelta: null,
          attendancePercentage: null,
        },
        examHistory: [],
        subjectAnalysis: [],
        topicAnalysis: { hasTopicData: false, message: 'No student profile linked.', topics: [] },
        suggestions: [],
      });
      return;
    }
    const analytics = await getStudentPerformanceAnalytics(studentId, { publishedOnly: true });
    sendSuccess(res, analytics);
  } catch (err) {
    next(err);
  }
});

// Parent Linked-Child Performance Analytics (Phase 4C — Published Results Only, Strict Isolation)
imsPortalRouter.get(
  '/parent/children/:studentId/analytics',
  requireRole('PARENT', 'ADMIN'),
  async (req, res, next) => {
    try {
      const studentDbId = Number(req.params.studentId);
      if (!Number.isInteger(studentDbId) || studentDbId <= 0) {
        sendError(res, 400, 'Invalid student ID.', 'INVALID_ID');
        return;
      }

      if (req.user!.role === 'PARENT') {
        const [linkRows] = await pool.query(
          `SELECT ps.id
           FROM parents p
           INNER JOIN parent_students ps ON ps.parent_id = p.id AND ps.is_active = 1
           WHERE p.user_id = ? AND p.deleted_at IS NULL AND p.is_active = 1 AND ps.student_id = ?
           LIMIT 1`,
          [req.user!.id, studentDbId]
        );
        if ((linkRows as Array<unknown>).length === 0) {
          sendError(
            res,
            403,
            'Access denied. This student is not linked to your parent account.',
            'FORBIDDEN_UNLINKED_STUDENT'
          );
          return;
        }
      }

      const analytics = await getStudentPerformanceAnalytics(studentDbId, { publishedOnly: true });
      sendSuccess(res, analytics);
    } catch (err) {
      next(err);
    }
  }
);
