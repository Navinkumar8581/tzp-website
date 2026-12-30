import { Router } from 'express';
import { pool } from '../config/db.js';
import { requireAuth, requireCsrf, requirePermission, requireRole } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import {
  assignExamStudentsSchema,
  blueprintCreateSchema,
  evaluateAttemptSchema,
  examCreateSchema,
  examUpdateSchema,
  generatePaperSchema,
} from '../validators/imsPhase4aSchemas.js';
import { sendError, sendSuccess } from '../utils/errors.js';
import { logAudit } from '../services/auditService.js';

export const imsExamsRouter = Router();

imsExamsRouter.use(requireAuth);
imsExamsRouter.use(requireCsrf);

function shuffleArray<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

// ==========================================
// TEST DASHBOARD
// ==========================================
imsExamsRouter.get('/dashboard', requireRole('ADMIN', 'TEACHER'), async (req, res, next) => {
  try {
    const isTeacher = req.user!.role === 'TEACHER';
    const userFilter = isTeacher ? 'AND created_by = ?' : '';
    const params = isTeacher ? [req.user!.id] : [];

    const [[qStats]] = (await pool.query(
      `SELECT COUNT(*) AS total_questions
       FROM question_bank WHERE deleted_at IS NULL ${userFilter}`,
      params
    )) as [Array<{ total_questions: number }>, unknown];

    const [[eStats]] = (await pool.query(
      `SELECT COUNT(*) AS total_tests,
              SUM(CASE WHEN status = 'Scheduled' THEN 1 ELSE 0 END) AS scheduled_tests,
              SUM(CASE WHEN status = 'Active' THEN 1 ELSE 0 END) AS active_tests,
              SUM(CASE WHEN status = 'Completed' THEN 1 ELSE 0 END) AS completed_tests
       FROM exams WHERE 1=1 ${userFilter}`,
      params
    )) as [
      Array<{
        total_tests: number;
        scheduled_tests: number;
        active_tests: number;
        completed_tests: number;
      }>,
      unknown,
    ];

    const [[pendingEval]] = (await pool.query(
      `SELECT COUNT(*) AS pending_evaluations
       FROM exam_attempts ea
       INNER JOIN exams ex ON ex.id = ea.exam_id
       WHERE ea.status IN ('Submitted', 'AutoSubmitted') ${isTeacher ? 'AND ex.created_by = ?' : ''}`,
      params
    )) as [Array<{ pending_evaluations: number }>, unknown];

    const [byCourse] = await pool.query(
      `SELECT c.name AS course_name, COUNT(ex.id) AS test_count
       FROM courses c
       LEFT JOIN exams ex ON ex.course_id = c.id
       WHERE c.deleted_at IS NULL
       GROUP BY c.id, c.name
       HAVING test_count > 0
       ORDER BY test_count DESC`
    );

    const [qByDiff] = await pool.query(
      `SELECT difficulty, COUNT(*) AS count
       FROM question_bank WHERE deleted_at IS NULL
       GROUP BY difficulty`
    );

    sendSuccess(res, {
      summary: {
        totalQuestions: Number(qStats?.total_questions ?? 0),
        totalTests: Number(eStats?.total_tests ?? 0),
        scheduledTests: Number(eStats?.scheduled_tests ?? 0),
        activeTests: Number(eStats?.active_tests ?? 0),
        completedTests: Number(eStats?.completed_tests ?? 0),
        pendingEvaluations: Number(pendingEval?.pending_evaluations ?? 0),
      },
      byCourse,
      questionDistribution: qByDiff,
    });
  } catch (err) {
    next(err);
  }
});

// ==========================================
// BLUEPRINTS
// ==========================================
imsExamsRouter.get('/blueprints', requireRole('ADMIN', 'TEACHER'), async (_req, res, next) => {
  try {
    const [rows] = await pool.query(
      `SELECT eb.*, c.name AS course_name, s.name AS subject_name
       FROM exam_blueprints eb
       INNER JOIN courses c ON c.id = eb.course_id
       LEFT JOIN subjects s ON s.id = eb.subject_id
       ORDER BY eb.created_at DESC`
    );
    sendSuccess(res, { blueprints: rows });
  } catch (err) {
    next(err);
  }
});

imsExamsRouter.post(
  '/blueprints',
  requireRole('ADMIN', 'TEACHER'),
  requirePermission('exams.create'),
  validateBody(blueprintCreateSchema),
  async (req, res, next) => {
    const conn = await pool.getConnection();
    try {
      const body = req.body as {
        name: string;
        courseId: number;
        subjectId?: number | null;
        totalQuestions: number;
        totalMarks: number;
        durationMinutes: number;
        negativeMarkingEnabled: boolean;
        chapters: string[];
        rules: Array<{
          chapterName?: string | null;
          difficulty?: string | null;
          questionType?: string | null;
          questionCount: number;
          marksPerQuestion: number;
        }>;
      };

      const sumQuestions = body.rules.reduce((acc, r) => acc + r.questionCount, 0);
      const sumMarks =
        Math.round(body.rules.reduce((acc, r) => acc + r.questionCount * r.marksPerQuestion, 0) * 100) /
        100;

      if (sumQuestions !== body.totalQuestions) {
        sendError(
          res,
          400,
          `Blueprint validation failed: rule question counts sum to ${sumQuestions}, expected ${body.totalQuestions}.`,
          'BLUEPRINT_COUNT_MISMATCH'
        );
        return;
      }
      if (Math.abs(sumMarks - body.totalMarks) > 0.01) {
        sendError(
          res,
          400,
          `Blueprint validation failed: rule marks sum to ${sumMarks}, expected ${body.totalMarks}.`,
          'BLUEPRINT_MARKS_MISMATCH'
        );
        return;
      }

      await conn.beginTransaction();

      const [bpRes] = await conn.query(
        `INSERT INTO exam_blueprints (
           name, course_id, subject_id, total_questions, total_marks, duration_minutes,
           negative_marking_enabled, chapters_json, created_by
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          body.name,
          body.courseId,
          body.subjectId ?? null,
          body.totalQuestions,
          body.totalMarks,
          body.durationMinutes,
          body.negativeMarkingEnabled ? 1 : 0,
          JSON.stringify(body.chapters),
          req.user!.id,
        ]
      );
      const blueprintId = (bpRes as { insertId: number }).insertId;

      for (const r of body.rules) {
        await conn.query(
          `INSERT INTO exam_blueprint_rules (
             blueprint_id, chapter_name, difficulty, question_type, question_count, marks_per_question
           ) VALUES (?, ?, ?, ?, ?, ?)`,
          [
            blueprintId,
            r.chapterName ?? null,
            r.difficulty ?? null,
            r.questionType ?? null,
            r.questionCount,
            r.marksPerQuestion,
          ]
        );
      }

      await conn.commit();
      sendSuccess(res, { id: blueprintId }, 201);
    } catch (err) {
      await conn.rollback().catch(() => {});
      next(err);
    } finally {
      conn.release();
    }
  }
);

// ==========================================
// EXAMS CRUD
// ==========================================
imsExamsRouter.get('/', requireRole('ADMIN', 'TEACHER'), async (req, res, next) => {
  try {
    const status = typeof req.query.status === 'string' ? req.query.status : '';
    const testMode = typeof req.query.testMode === 'string' ? req.query.testMode : '';
    const conditions = ['1=1'];
    const params: unknown[] = [];

    if (status) {
      conditions.push('ex.status = ?');
      params.push(status);
    }
    if (testMode) {
      conditions.push('ex.test_mode = ?');
      params.push(testMode);
    }

    const [rows] = await pool.query(
      `SELECT ex.*, c.name AS course_name, b.name AS batch_name, s.name AS subject_name,
              (SELECT COUNT(*) FROM exam_questions eq WHERE eq.exam_id = ex.id AND eq.paper_set = 'A') AS question_count,
              (SELECT COUNT(*) FROM exam_attempts ea WHERE ea.exam_id = ex.id) AS attempt_count
       FROM exams ex
       INNER JOIN courses c ON c.id = ex.course_id
       LEFT JOIN batches b ON b.id = ex.batch_id
       LEFT JOIN subjects s ON s.id = ex.subject_id
       WHERE ${conditions.join(' AND ')}
       ORDER BY ex.created_at DESC
       LIMIT 200`,
      params
    );
    sendSuccess(res, { exams: rows });
  } catch (err) {
    next(err);
  }
});

imsExamsRouter.post(
  '/',
  requireRole('ADMIN', 'TEACHER'),
  requirePermission('exams.create'),
  validateBody(examCreateSchema),
  async (req, res, next) => {
    try {
      const body = req.body as {
        title: string;
        category: string;
        courseId: number;
        batchId?: number | null;
        subjectId?: number | null;
        blueprintId?: number | null;
        testMode: 'Online' | 'Offline';
        startDate: string;
        startTime: string;
        endDate: string;
        durationMinutes: number;
        totalMarks: number;
        passingMarks: number;
        instructions?: string | null;
        shuffleQuestions: boolean;
        shuffleOptions: boolean;
        paperSetsCount: number;
        status: string;
        resultsPublished: boolean;
      };

      const startTime = body.startTime.length === 5 ? `${body.startTime}:00` : body.startTime;
      const examCode = `TZP-TST-${body.startDate.slice(0, 4)}-${Date.now().toString().slice(-5)}`;

      const [result] = await pool.query(
        `INSERT INTO exams (
           exam_code, title, category, course_id, batch_id, subject_id, blueprint_id,
           test_mode, start_date, start_time, end_date, duration_minutes, total_marks,
           passing_marks, instructions, shuffle_questions, shuffle_options, paper_sets_count,
           status, results_published, created_by
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          examCode,
          body.title,
          body.category,
          body.courseId,
          body.batchId ?? null,
          body.subjectId ?? null,
          body.blueprintId ?? null,
          body.testMode,
          body.startDate,
          startTime,
          body.endDate,
          body.durationMinutes,
          body.totalMarks,
          body.passingMarks,
          body.instructions ?? null,
          body.shuffleQuestions ? 1 : 0,
          body.shuffleOptions ? 1 : 0,
          body.paperSetsCount,
          body.status,
          body.resultsPublished ? 1 : 0,
          req.user!.id,
        ]
      );
      const examId = (result as { insertId: number }).insertId;

      await logAudit({
        actorUserId: req.user!.id,
        actorRole: req.user!.role,
        actorEmail: req.user!.email ?? req.user!.username,
        action: 'create_exam',
        entityType: 'exam',
        entityId: examCode,
        newValues: { title: body.title, testMode: body.testMode, totalMarks: body.totalMarks },
        ipAddress: req.ip,
      });

      sendSuccess(res, { id: examId, examCode }, 201);
    } catch (err) {
      next(err);
    }
  }
);

imsExamsRouter.patch(
  '/:id',
  requireRole('ADMIN', 'TEACHER'),
  requirePermission('exams.create'),
  validateBody(examUpdateSchema),
  async (req, res, next) => {
    try {
      const id = Number(req.params.id);
      const [rows] = await pool.query(`SELECT * FROM exams WHERE id = ? LIMIT 1`, [id]);
      const existing = (rows as Array<Record<string, unknown>>)[0];
      if (!existing) {
        sendError(res, 404, 'Exam not found.', 'NOT_FOUND');
        return;
      }

      const body = req.body as Record<string, unknown>;
      await pool.query(
        `UPDATE exams
         SET title = ?, status = ?, results_published = ?, duration_minutes = ?,
             total_marks = ?, passing_marks = ?, instructions = ?
         WHERE id = ?`,
        [
          body.title ?? existing.title,
          body.status ?? existing.status,
          body.resultsPublished !== undefined
            ? body.resultsPublished
              ? 1
              : 0
            : existing.results_published,
          body.durationMinutes ?? existing.duration_minutes,
          body.totalMarks ?? existing.total_marks,
          body.passingMarks ?? existing.passing_marks,
          body.instructions !== undefined ? body.instructions : existing.instructions,
          id,
        ]
      );

      sendSuccess(res, { message: 'Exam updated.' });
    } catch (err) {
      next(err);
    }
  }
);

// ==========================================
// AUTOMATIC QUESTION PAPER GENERATOR
// ==========================================
imsExamsRouter.post(
  '/:id/generate-paper',
  requireRole('ADMIN', 'TEACHER'),
  requirePermission('exams.create'),
  validateBody(generatePaperSchema),
  async (req, res, next) => {
    const conn = await pool.getConnection();
    try {
      const examId = Number(req.params.id);
      const body = req.body as {
        questionIds?: number[];
        chapters?: string[];
        difficulty?: string;
        questionType?: string;
        count?: number;
        setsCount?: number;
      };

      const [examRows] = await conn.query(`SELECT * FROM exams WHERE id = ? LIMIT 1`, [examId]);
      const exam = (
        examRows as Array<{
          id: number;
          course_id: number;
          subject_id: number | null;
          blueprint_id: number | null;
          shuffle_questions: number;
          paper_sets_count: number;
        }>
      )[0];
      if (!exam) {
        sendError(res, 404, 'Exam not found.', 'NOT_FOUND');
        return;
      }

      let selectedQuestions: Array<{ id: number; marks: string; negative_marks: string }> = [];

      if (body.questionIds && body.questionIds.length > 0) {
        const [qRows] = await conn.query(
          `SELECT id, marks, negative_marks FROM question_bank
           WHERE id IN (?) AND deleted_at IS NULL`,
          [body.questionIds]
        );
        selectedQuestions = qRows as typeof selectedQuestions;
      } else if (exam.blueprint_id) {
        const [rules] = await conn.query(
          `SELECT * FROM exam_blueprint_rules WHERE blueprint_id = ?`,
          [exam.blueprint_id]
        );
        const pickedIds = new Set<number>();
        for (const r of rules as Array<{
          chapter_name: string | null;
          difficulty: string | null;
          question_type: string | null;
          question_count: number;
          marks_per_question: string;
        }>) {
          const conds = ['course_id = ?', "status = 'Published'", 'deleted_at IS NULL'];
          const params: unknown[] = [exam.course_id];
          if (r.chapter_name) {
            conds.push('chapter_name = ?');
            params.push(r.chapter_name);
          }
          if (r.difficulty) {
            conds.push('difficulty = ?');
            params.push(r.difficulty);
          }
          if (r.question_type) {
            conds.push('question_type = ?');
            params.push(r.question_type);
          }
          if (pickedIds.size > 0) {
            conds.push('id NOT IN (?)');
            params.push(Array.from(pickedIds));
          }
          const [poolRows] = await conn.query(
            `SELECT id, negative_marks FROM question_bank WHERE ${conds.join(' AND ')} ORDER BY RAND() LIMIT ?`,
            [...params, r.question_count]
          );
          const found = poolRows as Array<{ id: number; negative_marks: string }>;
          if (found.length < r.question_count) {
            sendError(
              res,
              400,
              `Insufficient questions in Question Bank for blueprint rule (needed ${r.question_count}, found ${found.length}).`,
              'INSUFFICIENT_QUESTIONS'
            );
            return;
          }
          for (const item of found) {
            pickedIds.add(item.id);
            selectedQuestions.push({
              id: item.id,
              marks: r.marks_per_question,
              negative_marks: item.negative_marks,
            });
          }
        }
      } else {
        const conds = ['course_id = ?', "status = 'Published'", 'deleted_at IS NULL'];
        const params: unknown[] = [exam.course_id];
        if (exam.subject_id) {
          conds.push('(subject_id = ? OR subject_id IS NULL)');
          params.push(exam.subject_id);
        }
        if (body.chapters && body.chapters.length > 0) {
          conds.push('chapter_name IN (?)');
          params.push(body.chapters);
        }
        if (body.difficulty) {
          conds.push('difficulty = ?');
          params.push(body.difficulty);
        }
        if (body.questionType) {
          conds.push('question_type = ?');
          params.push(body.questionType);
        }
        const limit = body.count || 10;
        const [qRows] = await conn.query(
          `SELECT id, marks, negative_marks FROM question_bank
           WHERE ${conds.join(' AND ')} ORDER BY RAND() LIMIT ?`,
          [...params, limit]
        );
        selectedQuestions = qRows as typeof selectedQuestions;
      }

      if (selectedQuestions.length === 0) {
        sendError(res, 400, 'No matching published questions found.', 'NO_QUESTIONS');
        return;
      }

      const setsCount = Math.min(Math.max(body.setsCount ?? exam.paper_sets_count, 1), 3);
      const setNames = ['A', 'B', 'C'].slice(0, setsCount);

      await conn.beginTransaction();
      await conn.query(`DELETE FROM exam_questions WHERE exam_id = ?`, [examId]);

      for (const setName of setNames) {
        const ordered =
          exam.shuffle_questions === 1 || setName !== 'A'
            ? shuffleArray(selectedQuestions)
            : selectedQuestions;
        for (let i = 0; i < ordered.length; i += 1) {
          await conn.query(
            `INSERT INTO exam_questions (exam_id, question_id, paper_set, question_order, marks, negative_marks)
             VALUES (?, ?, ?, ?, ?, ?)`,
            [examId, ordered[i].id, setName, i + 1, ordered[i].marks, ordered[i].negative_marks]
          );
        }
      }

      await conn.commit();
      sendSuccess(res, { sets: setNames, questionCount: selectedQuestions.length });
    } catch (err) {
      await conn.rollback().catch(() => {});
      next(err);
    } finally {
      conn.release();
    }
  }
);

// Printable Paper & Answer Key (Admin & Teacher only for Answer Key!)
imsExamsRouter.get('/:id/paper', requireRole('ADMIN', 'TEACHER'), async (req, res, next) => {
  try {
    const examId = Number(req.params.id);
    const set = typeof req.query.set === 'string' ? req.query.set.toUpperCase() : 'A';
    const includeAnswers = req.query.includeAnswers === 'true';

    const [examRows] = await pool.query(
      `SELECT ex.*, c.name AS course_name, b.name AS batch_name, s.name AS subject_name
       FROM exams ex
       INNER JOIN courses c ON c.id = ex.course_id
       LEFT JOIN batches b ON b.id = ex.batch_id
       LEFT JOIN subjects s ON s.id = ex.subject_id
       WHERE ex.id = ? LIMIT 1`,
      [examId]
    );
    const exam = (examRows as Array<Record<string, unknown>>)[0];
    if (!exam) {
      sendError(res, 404, 'Exam not found.', 'NOT_FOUND');
      return;
    }

    const [questions] = await pool.query(
      `SELECT eq.id AS exam_question_id, eq.question_order, eq.marks, eq.negative_marks,
              qb.id AS question_id, qb.question_type, qb.difficulty, qb.title, qb.description,
              qb.image_url, qb.chapter_name,
              ${includeAnswers ? 'qb.correct_answer_json, qb.explanation,' : ''}
              0 AS _pad
       FROM exam_questions eq
       INNER JOIN question_bank qb ON qb.id = eq.question_id
       WHERE eq.exam_id = ? AND eq.paper_set = ?
       ORDER BY eq.question_order ASC`,
      [examId, set]
    );

    const qIds = (questions as Array<{ question_id: number }>).map((q) => q.question_id);
    let optionsMap = new Map<number, unknown[]>();
    if (qIds.length > 0) {
      const [optRows] = await pool.query(
        `SELECT question_id, option_label, option_text ${includeAnswers ? ', is_correct' : ''}
         FROM question_options WHERE question_id IN (?) ORDER BY sort_order ASC`,
        [qIds]
      );
      for (const opt of optRows as Array<{ question_id: number }>) {
        const list = optionsMap.get(opt.question_id) ?? [];
        list.push(opt);
        optionsMap.set(opt.question_id, list);
      }
    }

    const enriched = (questions as Array<{ question_id: number }>).map((q) => ({
      ...q,
      options: optionsMap.get(q.question_id) ?? [],
    }));

    sendSuccess(res, { exam, set, includeAnswers, questions: enriched });
  } catch (err) {
    next(err);
  }
});

// Assign students & Offline attendance sheet
imsExamsRouter.post(
  '/:id/assign',
  requireRole('ADMIN', 'TEACHER'),
  requirePermission('exams.create'),
  validateBody(assignExamStudentsSchema),
  async (req, res, next) => {
    try {
      const examId = Number(req.params.id);
      const { batchId, studentIds } = req.body as { batchId?: number; studentIds?: number[] };

      let targetStudentIds = studentIds ?? [];
      if (batchId) {
        const [enrRows] = await pool.query(
          `SELECT student_id FROM enrolments WHERE batch_id = ? AND status = 'active'`,
          [batchId]
        );
        targetStudentIds = Array.from(
          new Set([...targetStudentIds, ...(enrRows as Array<{ student_id: number }>).map((r) => r.student_id)])
        );
      }

      for (const sid of targetStudentIds) {
        await pool.query(
          `INSERT IGNORE INTO exam_assignments (exam_id, student_id) VALUES (?, ?)`,
          [examId, sid]
        );
      }
      sendSuccess(res, { assignedCount: targetStudentIds.length });
    } catch (err) {
      next(err);
    }
  }
);

imsExamsRouter.get('/:id/offline-sheet', requireRole('ADMIN', 'TEACHER'), async (req, res, next) => {
  try {
    const examId = Number(req.params.id);
    const [students] = await pool.query(
      `SELECT st.id, st.student_id, st.full_name, st.mobile
       FROM exam_assignments ea
       INNER JOIN students st ON st.id = ea.student_id
       WHERE ea.exam_id = ? AND st.deleted_at IS NULL
       ORDER BY st.full_name ASC`,
      [examId]
    );
    sendSuccess(res, { students });
  } catch (err) {
    next(err);
  }
});

// ==========================================
// ANSWER EVALUATION (Teacher & Admin)
// ==========================================
imsExamsRouter.get('/:id/attempts', requireRole('ADMIN', 'TEACHER'), async (req, res, next) => {
  try {
    const examId = Number(req.params.id);
    const [attempts] = await pool.query(
      `SELECT ea.*, st.student_id AS student_code, st.full_name AS student_name
       FROM exam_attempts ea
       INNER JOIN students st ON st.id = ea.student_id
       WHERE ea.exam_id = ?
       ORDER BY ea.submitted_at DESC, ea.started_at DESC`,
      [examId]
    );
    sendSuccess(res, { attempts });
  } catch (err) {
    next(err);
  }
});

imsExamsRouter.get(
  '/attempts/:attemptId/review',
  requireRole('ADMIN', 'TEACHER'),
  async (req, res, next) => {
    try {
      const attemptId = Number(req.params.attemptId);
      const [attRows] = await pool.query(
        `SELECT ea.*, ex.title AS exam_title, ex.total_marks, st.student_id AS student_code, st.full_name AS student_name
         FROM exam_attempts ea
         INNER JOIN exams ex ON ex.id = ea.exam_id
         INNER JOIN students st ON st.id = ea.student_id
         WHERE ea.id = ? LIMIT 1`,
        [attemptId]
      );
      const attempt = (attRows as Array<Record<string, unknown> & { exam_id: number; paper_set: string }>)[0];
      if (!attempt) {
        sendError(res, 404, 'Attempt not found.', 'NOT_FOUND');
        return;
      }

      const [items] = await pool.query(
        `SELECT eq.question_id, eq.question_order, eq.marks AS max_marks,
                qb.question_type, qb.title, qb.correct_answer_json, qb.explanation,
                ans.answer_json AS student_answer, ans.is_auto_evaluated, ans.auto_marks,
                ev.marks_awarded, ev.remarks, ev.is_finalized
         FROM exam_questions eq
         INNER JOIN question_bank qb ON qb.id = eq.question_id
         LEFT JOIN exam_answers ans ON ans.attempt_id = ? AND ans.question_id = eq.question_id
         LEFT JOIN exam_evaluations ev ON ev.attempt_id = ? AND ev.question_id = eq.question_id
         WHERE eq.exam_id = ? AND eq.paper_set = ?
         ORDER BY eq.question_order ASC`,
        [attemptId, attemptId, attempt.exam_id, attempt.paper_set]
      );

      sendSuccess(res, { attempt, items });
    } catch (err) {
      next(err);
    }
  }
);

imsExamsRouter.post(
  '/attempts/:attemptId/evaluate',
  requireRole('ADMIN', 'TEACHER'),
  requirePermission('exams.enter_marks'),
  validateBody(evaluateAttemptSchema),
  async (req, res, next) => {
    const conn = await pool.getConnection();
    try {
      const attemptId = Number(req.params.attemptId);
      const { finalize, evaluations } = req.body as {
        finalize: boolean;
        evaluations: Array<{ questionId: number; marksAwarded: number; remarks?: string | null }>;
      };

      await conn.beginTransaction();

      const [attRows] = await conn.query(
        `SELECT id, exam_id, paper_set, auto_score FROM exam_attempts WHERE id = ? FOR UPDATE`,
        [attemptId]
      );
      const attempt = (
        attRows as Array<{ id: number; exam_id: number; paper_set: string; auto_score: string }>
      )[0];
      if (!attempt) {
        await conn.rollback();
        sendError(res, 404, 'Attempt not found.', 'NOT_FOUND');
        return;
      }

      const [qRows] = await conn.query(
        `SELECT question_id, marks FROM exam_questions WHERE exam_id = ? AND paper_set = ?`,
        [attempt.exam_id, attempt.paper_set]
      );
      const maxMarksMap = new Map<number, number>();
      for (const q of qRows as Array<{ question_id: number; marks: string }>) {
        maxMarksMap.set(q.question_id, Number(q.marks));
      }

      for (const ev of evaluations) {
        const maxMarks = maxMarksMap.get(ev.questionId);
        if (maxMarks === undefined) {
          await conn.rollback();
          sendError(res, 400, `Question #${ev.questionId} is not part of this attempt.`, 'INVALID_QUESTION');
          return;
        }
        if (ev.marksAwarded > maxMarks) {
          await conn.rollback();
          sendError(
            res,
            400,
            `Awarded marks (${ev.marksAwarded}) cannot exceed maximum marks (${maxMarks}) for question #${ev.questionId}.`,
            'MARKS_EXCEED_MAX'
          );
          return;
        }

        await conn.query(
          `INSERT INTO exam_evaluations (
             attempt_id, question_id, marks_awarded, max_marks, remarks, is_finalized, evaluated_by
           ) VALUES (?, ?, ?, ?, ?, ?, ?)
           ON DUPLICATE KEY UPDATE
             marks_awarded = VALUES(marks_awarded),
             remarks = VALUES(remarks),
             is_finalized = VALUES(is_finalized),
             evaluated_by = VALUES(evaluated_by)`,
          [
            attemptId,
            ev.questionId,
            ev.marksAwarded,
            maxMarks,
            ev.remarks ?? null,
            finalize ? 1 : 0,
            req.user!.id,
          ]
        );
      }

      const [[sumRow]] = (await conn.query(
        `SELECT COALESCE(SUM(marks_awarded), 0) AS manual_sum FROM exam_evaluations WHERE attempt_id = ?`,
        [attemptId]
      )) as [Array<{ manual_sum: string }>, unknown];

      const manualScore = Number(sumRow.manual_sum);
      const totalScore = Math.round((Number(attempt.auto_score) + manualScore) * 100) / 100;

      await conn.query(
        `UPDATE exam_attempts
         SET manual_score = ?, total_score = ?, status = ?
         WHERE id = ?`,
        [manualScore, totalScore, finalize ? 'Evaluated' : 'Submitted', attemptId]
      );

      await conn.commit();
      sendSuccess(res, { manualScore, totalScore, finalized: finalize });
    } catch (err) {
      await conn.rollback().catch(() => {});
      next(err);
    } finally {
      conn.release();
    }
  }
);
