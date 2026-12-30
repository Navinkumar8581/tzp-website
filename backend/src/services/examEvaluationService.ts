import { pool } from '../config/db.js';

function parseJsonSafe(val: unknown): unknown {
  if (val === null || val === undefined) return null;
  if (typeof val === 'string') {
    try {
      return JSON.parse(val);
    } catch {
      return val;
    }
  }
  return val;
}

export async function runObjectiveAutoEvaluation(attemptId: number): Promise<{
  autoScore: number;
  manualScore: number;
  totalScore: number;
  hasSubjective: boolean;
}> {
  const [attemptRows] = await pool.query(
    `SELECT id, exam_id, paper_set, manual_score FROM exam_attempts WHERE id = ? LIMIT 1`,
    [attemptId]
  );
  const attempt = (
    attemptRows as Array<{ id: number; exam_id: number; paper_set: string; manual_score: string }>
  )[0];
  if (!attempt) {
    return { autoScore: 0, manualScore: 0, totalScore: 0, hasSubjective: false };
  }

  const [questions] = await pool.query(
    `SELECT eq.question_id, eq.marks, eq.negative_marks,
            qb.question_type, qb.correct_answer_json
     FROM exam_questions eq
     INNER JOIN question_bank qb ON qb.id = eq.question_id
     WHERE eq.exam_id = ? AND eq.paper_set = ?`,
    [attempt.exam_id, attempt.paper_set]
  );

  const [answers] = await pool.query(
    `SELECT id, question_id, answer_json FROM exam_answers WHERE attempt_id = ?`,
    [attemptId]
  );
  const ansMap = new Map<number, { id: number; answer: unknown }>();
  for (const a of answers as Array<{ id: number; question_id: number; answer_json: unknown }>) {
    ansMap.set(a.question_id, { id: a.id, answer: parseJsonSafe(a.answer_json) });
  }

  let autoScore = 0;
  let hasSubjective = false;
  const objectiveTypes = new Set(['MCQ', 'MSQ', 'TRUE_FALSE', 'FILL_BLANK']);

  for (const q of questions as Array<{
    question_id: number;
    marks: string;
    negative_marks: string;
    question_type: string;
    correct_answer_json: unknown;
  }>) {
    if (!objectiveTypes.has(q.question_type)) {
      hasSubjective = true;
      continue;
    }

    const ansRec = ansMap.get(q.question_id);
    if (!ansRec || ansRec.answer === null || ansRec.answer === undefined || ansRec.answer === '') {
      continue;
    }

    const expectedRaw = parseJsonSafe(q.correct_answer_json);
    const maxMarks = Number(q.marks);
    const negMarks = Number(q.negative_marks);
    let isCorrect = false;

    if (q.question_type === 'MSQ') {
      const expArr = Array.isArray(expectedRaw)
        ? expectedRaw.map((x) => String(x).trim().toUpperCase()).sort()
        : String(expectedRaw ?? '')
            .split(',')
            .map((x) => x.trim().toUpperCase())
            .filter(Boolean)
            .sort();
      const gotArr = Array.isArray(ansRec.answer)
        ? ansRec.answer.map((x) => String(x).trim().toUpperCase()).sort()
        : String(ansRec.answer ?? '')
            .split(',')
            .map((x) => x.trim().toUpperCase())
            .filter(Boolean)
            .sort();
      isCorrect = expArr.length > 0 && JSON.stringify(expArr) === JSON.stringify(gotArr);
    } else {
      const expStr = String(expectedRaw ?? '').trim().toLowerCase();
      const gotStr = String(ansRec.answer ?? '').trim().toLowerCase();
      isCorrect = expStr !== '' && expStr === gotStr;
    }

    const awarded = isCorrect ? maxMarks : -negMarks;
    autoScore += awarded;

    await pool.query(
      `UPDATE exam_answers SET is_auto_evaluated = 1, auto_marks = ? WHERE id = ?`,
      [awarded, ansRec.id]
    );
  }

  autoScore = Math.round(autoScore * 100) / 100;
  const manualScore = Number(attempt.manual_score);
  const totalScore = Math.round((autoScore + manualScore) * 100) / 100;

  await pool.query(
    `UPDATE exam_attempts SET auto_score = ?, total_score = ? WHERE id = ?`,
    [autoScore, totalScore, attemptId]
  );

  return { autoScore, manualScore, totalScore, hasSubjective };
}
