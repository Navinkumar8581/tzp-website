import { pool } from '../config/db.js';

interface GradeRule {
  minPct: number;
  grade: string;
  division: string;
}

function parseRules(raw: unknown): GradeRule[] {
  let arr: GradeRule[] = [];
  if (typeof raw === 'string') {
    try {
      arr = JSON.parse(raw) as GradeRule[];
    } catch {
      arr = [];
    }
  } else if (Array.isArray(raw)) {
    arr = raw as GradeRule[];
  }
  return arr.sort((a, b) => b.minPct - a.minPct);
}

function resolveGrade(pct: number, rules: GradeRule[]): { grade: string; division: string } {
  for (const r of rules) {
    if (pct >= r.minPct) {
      return { grade: r.grade, division: r.division };
    }
  }
  return { grade: 'F', division: 'Fail' };
}

export async function calculateAndSaveResults(examId: number): Promise<{
  processedCount: number;
}> {
  const [examRows] = await pool.query(
    `SELECT id, course_id, batch_id, total_marks, passing_marks, results_published
     FROM exams WHERE id = ? LIMIT 1`,
    [examId]
  );
  const exam = (
    examRows as Array<{
      id: number;
      course_id: number;
      batch_id: number | null;
      total_marks: string;
      passing_marks: string;
      results_published: number;
    }>
  )[0];
  if (!exam) return { processedCount: 0 };

  // Load grading scale for course or default
  const [scaleRows] = await pool.query(
    `SELECT rules_json FROM grading_scales
     WHERE course_id = ? OR is_default = 1
     ORDER BY (course_id = ?) DESC, is_default DESC
     LIMIT 1`,
    [exam.course_id, exam.course_id]
  );
  const rules = parseRules((scaleRows as Array<{ rules_json: unknown }>)[0]?.rules_json);

  // Sync any Evaluated Phase 4A online attempts into exam_marks if not yet in exam_marks
  const [evalAttempts] = await pool.query(
    `SELECT ea.student_id, ea.total_score, ea.submitted_at
     FROM exam_attempts ea
     WHERE ea.exam_id = ? AND ea.status = 'Evaluated'`,
    [examId]
  );
  for (const att of evalAttempts as Array<{ student_id: number; total_score: string }>) {
    await pool.query(
      `INSERT IGNORE INTO exam_marks (
         exam_id, student_id, batch_id, subject_id, subject_key, max_marks, passing_marks,
         marks_obtained, grace_marks, attendance_status, status, entered_by
       )
       SELECT ?, ?, ?, NULL, 0, ?, ?, ?, 0.00, 'Present', 'Finalized', created_by
       FROM exams WHERE id = ?`,
      [
        examId,
        att.student_id,
        exam.batch_id,
        exam.total_marks,
        exam.passing_marks,
        att.total_score,
        examId,
      ]
    );
  }

  // Load all exam_marks for this exam
  const [markRows] = await pool.query(
    `SELECT em.*, st.id AS st_id
     FROM exam_marks em
     INNER JOIN students st ON st.id = em.student_id
     WHERE em.exam_id = ? AND st.deleted_at IS NULL`,
    [examId]
  );

  const byStudent = new Map<
    number,
    {
      batchId: number | null;
      totalObtained: number;
      totalMax: number;
      allAbsent: boolean;
      anySubjectFailed: boolean;
    }
  >();

  for (const m of markRows as Array<{
    student_id: number;
    batch_id: number | null;
    max_marks: string;
    passing_marks: string;
    marks_obtained: string;
    grace_marks: string;
    attendance_status: 'Present' | 'Absent' | 'Exempted';
  }>) {
    const cur = byStudent.get(m.student_id) ?? {
      batchId: m.batch_id ?? exam.batch_id,
      totalObtained: 0,
      totalMax: 0,
      allAbsent: true,
      anySubjectFailed: false,
    };

    if (m.attendance_status !== 'Exempted') {
      cur.totalMax += Number(m.max_marks);
    }
    if (m.attendance_status === 'Present') {
      cur.allAbsent = false;
      const effective = Number(m.marks_obtained) + Number(m.grace_marks);
      cur.totalObtained += effective;
      if (effective < Number(m.passing_marks)) {
        cur.anySubjectFailed = true;
      }
    } else if (m.attendance_status === 'Absent') {
      cur.anySubjectFailed = true;
    }

    byStudent.set(m.student_id, cur);
  }

  interface ComputedRow {
    studentId: number;
    batchId: number | null;
    totalObtained: number;
    totalMax: number;
    percentage: number;
    grade: string;
    division: string;
    resultStatus: 'Pass' | 'Fail' | 'Absent';
  }

  const computed: ComputedRow[] = [];
  const overallPassing = Number(exam.passing_marks);

  for (const [studentId, agg] of byStudent.entries()) {
    const totalObtained = Math.round(agg.totalObtained * 100) / 100;
    const totalMax = Math.round(agg.totalMax * 100) / 100;
    const percentage = totalMax > 0 ? Math.round((totalObtained / totalMax) * 10000) / 100 : 0;

    let resultStatus: 'Pass' | 'Fail' | 'Absent' = 'Pass';
    if (agg.allAbsent) {
      resultStatus = 'Absent';
    } else if (agg.anySubjectFailed || totalObtained < overallPassing) {
      resultStatus = 'Fail';
    }

    const { grade, division } =
      resultStatus === 'Absent'
        ? { grade: 'AB', division: 'Absent' }
        : resultStatus === 'Fail'
          ? { grade: 'F', division: 'Fail' }
          : resolveGrade(percentage, rules);

    computed.push({
      studentId,
      batchId: agg.batchId,
      totalObtained,
      totalMax,
      percentage,
      grade,
      division,
      resultStatus,
    });
  }

  // Standard Competition Ranking (1, 1, 3) for Course Rank (non-absent)
  const rankable = computed
    .filter((c) => c.resultStatus !== 'Absent')
    .sort((a, b) => b.totalObtained - a.totalObtained);

  const courseRankMap = new Map<number, number>();
  let prevScore: number | null = null;
  let currentRank = 0;
  for (let i = 0; i < rankable.length; i += 1) {
    if (prevScore === null || rankable[i].totalObtained < prevScore) {
      currentRank = i + 1;
      prevScore = rankable[i].totalObtained;
    }
    courseRankMap.set(rankable[i].studentId, currentRank);
  }

  // Batch-wise Ranking
  const batchRankMap = new Map<number, number>();
  const byBatch = new Map<number, ComputedRow[]>();
  for (const r of rankable) {
    const bKey = r.batchId ?? 0;
    const list = byBatch.get(bKey) ?? [];
    list.push(r);
    byBatch.set(bKey, list);
  }
  for (const list of byBatch.values()) {
    list.sort((a, b) => b.totalObtained - a.totalObtained);
    let bPrev: number | null = null;
    let bRank = 0;
    for (let i = 0; i < list.length; i += 1) {
      if (bPrev === null || list[i].totalObtained < bPrev) {
        bRank = i + 1;
        bPrev = list[i].totalObtained;
      }
      batchRankMap.set(list[i].studentId, bRank);
    }
  }

  for (const item of computed) {
    await pool.query(
      `INSERT INTO result_summaries (
         exam_id, student_id, batch_id, course_id, total_obtained, total_max,
         percentage, grade, division, result_status, batch_rank, course_rank, is_published
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
         batch_id = VALUES(batch_id),
         total_obtained = VALUES(total_obtained),
         total_max = VALUES(total_max),
         percentage = VALUES(percentage),
         grade = VALUES(grade),
         division = VALUES(division),
         result_status = VALUES(result_status),
         batch_rank = VALUES(batch_rank),
         course_rank = VALUES(course_rank)`,
      [
        examId,
        item.studentId,
        item.batchId,
        exam.course_id,
        item.totalObtained,
        item.totalMax,
        item.percentage,
        item.grade,
        item.division,
        item.resultStatus,
        batchRankMap.get(item.studentId) ?? null,
        courseRankMap.get(item.studentId) ?? null,
        exam.results_published,
      ]
    );
  }

  return { processedCount: computed.length };
}
