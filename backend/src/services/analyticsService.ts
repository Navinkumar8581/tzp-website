import { pool } from '../config/db.js';

export interface StudentAnalyticsResult {
  student: {
    id: number;
    student_id: string;
    full_name: string;
  } | null;
  overview: {
    totalExams: number;
    averagePercentage: number;
    highestPercentage: number;
    lowestPercentage: number;
    passCount: number;
    failCount: number;
    absentCount: number;
    trendStatus: 'improved' | 'declined' | 'stable' | 'insufficient_data';
    trendDelta: number | null;
    attendancePercentage: number | null;
  };
  examHistory: Array<{
    exam_id: number;
    exam_code: string;
    exam_title: string;
    start_date: string;
    total_obtained: number;
    total_max: number;
    percentage: number;
    grade: string;
    result_status: string;
  }>;
  subjectAnalysis: Array<{
    subject_name: string;
    tests_attempted: number;
    average_percentage: number;
    highest_marks: number;
    lowest_marks: number;
    strength: 'Strong' | 'Average' | 'Weak';
  }>;
  topicAnalysis: {
    hasTopicData: boolean;
    message: string | null;
    topics: Array<{
      chapter_name: string;
      topic_name: string | null;
      questions_attempted: number;
      accuracy_percentage: number;
      classification: 'Strong' | 'Needs Revision' | 'Weak';
    }>;
  };
  suggestions: string[];
}

export async function getStudentPerformanceAnalytics(
  studentDbId: number,
  options: { publishedOnly: boolean }
): Promise<StudentAnalyticsResult> {
  const [stRows] = await pool.query(
    `SELECT id, student_id, full_name FROM students WHERE id = ? AND deleted_at IS NULL LIMIT 1`,
    [studentDbId]
  );
  const student = (stRows as Array<{ id: number; student_id: string; full_name: string }>)[0] ?? null;

  if (!student) {
    return {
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
      topicAnalysis: {
        hasTopicData: false,
        message: 'Student not found.',
        topics: [],
      },
      suggestions: [],
    };
  }

  const pubFilter = options.publishedOnly ? 'AND rs.is_published = 1' : '';

  const [historyRows] = await pool.query(
    `SELECT rs.exam_id, ex.exam_code, ex.title AS exam_title, ex.start_date,
            rs.total_obtained, rs.total_max, rs.percentage, rs.grade, rs.result_status
     FROM result_summaries rs
     INNER JOIN exams ex ON ex.id = rs.exam_id
     WHERE rs.student_id = ? ${pubFilter}
     ORDER BY ex.start_date ASC, rs.id ASC`,
    [studentDbId]
  );

  const history = (
    historyRows as Array<{
      exam_id: number;
      exam_code: string;
      exam_title: string;
      start_date: string;
      total_obtained: string;
      total_max: string;
      percentage: string;
      grade: string;
      result_status: string;
    }>
  ).map((r) => ({
    ...r,
    total_obtained: Number(r.total_obtained),
    total_max: Number(r.total_max),
    percentage: Number(r.percentage),
  }));

  const totalExams = history.length;
  let passCount = 0;
  let failCount = 0;
  let absentCount = 0;
  const pcts: number[] = [];

  for (const h of history) {
    if (h.result_status === 'Pass') passCount += 1;
    else if (h.result_status === 'Fail') failCount += 1;
    else if (h.result_status === 'Absent') absentCount += 1;
    if (h.result_status !== 'Absent') {
      pcts.push(h.percentage);
    }
  }

  const averagePercentage =
    pcts.length > 0 ? Math.round((pcts.reduce((a, b) => a + b, 0) / pcts.length) * 100) / 100 : 0;
  const highestPercentage = pcts.length > 0 ? Math.max(...pcts) : 0;
  const lowestPercentage = pcts.length > 0 ? Math.min(...pcts) : 0;

  // Trend: strictly require >= 2 non-absent tests
  let trendStatus: StudentAnalyticsResult['overview']['trendStatus'] = 'insufficient_data';
  let trendDelta: number | null = null;
  if (pcts.length >= 2) {
    const prev = pcts[pcts.length - 2];
    const latest = pcts[pcts.length - 1];
    trendDelta = Math.round((latest - prev) * 100) / 100;
    if (trendDelta >= 2) trendStatus = 'improved';
    else if (trendDelta <= -2) trendStatus = 'declined';
    else trendStatus = 'stable';
  }

  // Attendance correlation
  const [[attStats]] = (await pool.query(
    `SELECT COUNT(*) AS total_cnt,
            SUM(CASE WHEN status IN ('Present','Late') THEN 1 ELSE 0 END) AS present_cnt
     FROM student_attendance
     WHERE student_id = ? AND status != 'Holiday'`,
    [studentDbId]
  )) as [Array<{ total_cnt: number; present_cnt: number }>, unknown];
  const attTotal = Number(attStats?.total_cnt ?? 0);
  const attendancePercentage =
    attTotal > 0 ? Math.round((Number(attStats.present_cnt) / attTotal) * 1000) / 10 : null;

  // Subject-wise analysis from exam_marks
  const emPubFilter = options.publishedOnly ? 'AND ex.results_published = 1' : '';
  const [subjRows] = await pool.query(
    `SELECT COALESCE(s.name, 'General / Combined') AS subject_name,
            COUNT(em.id) AS tests_attempted,
            ROUND(AVG(((em.marks_obtained + em.grace_marks) / NULLIF(em.max_marks, 0)) * 100), 2) AS avg_pct,
            MAX(em.marks_obtained + em.grace_marks) AS highest_marks,
            MIN(em.marks_obtained + em.grace_marks) AS lowest_marks
     FROM exam_marks em
     INNER JOIN exams ex ON ex.id = em.exam_id
     LEFT JOIN subjects s ON s.id = em.subject_id
     WHERE em.student_id = ? AND em.attendance_status = 'Present' ${emPubFilter}
     GROUP BY COALESCE(s.name, 'General / Combined')
     ORDER BY avg_pct ASC`,
    [studentDbId]
  );

  const subjectAnalysis = (
    subjRows as Array<{
      subject_name: string;
      tests_attempted: number;
      avg_pct: string;
      highest_marks: string;
      lowest_marks: string;
    }>
  ).map((r) => {
    const avg = Number(r.avg_pct ?? 0);
    const strength: 'Strong' | 'Average' | 'Weak' =
      avg >= 75 ? 'Strong' : avg >= 50 ? 'Average' : 'Weak';
    return {
      subject_name: r.subject_name,
      tests_attempted: Number(r.tests_attempted),
      average_percentage: avg,
      highest_marks: Number(r.highest_marks),
      lowest_marks: Number(r.lowest_marks),
      strength,
    };
  });

  // Topic-wise weakness detection (ONLY from real evaluated exam_answers + question_bank)
  const attPubFilter = options.publishedOnly ? 'AND ex.results_published = 1' : '';
  const [topicRows] = await pool.query(
    `SELECT qb.chapter_name,
            qb.topic_name,
            COUNT(ans.id) AS questions_attempted,
            SUM(COALESCE(ev.marks_awarded, ans.auto_marks, 0)) AS scored_marks,
            SUM(eq.marks) AS max_marks
     FROM exam_answers ans
     INNER JOIN exam_attempts ea ON ea.id = ans.attempt_id
     INNER JOIN exams ex ON ex.id = ea.exam_id
     INNER JOIN exam_questions eq ON eq.exam_id = ea.exam_id AND eq.paper_set = ea.paper_set AND eq.question_id = ans.question_id
     INNER JOIN question_bank qb ON qb.id = ans.question_id
     LEFT JOIN exam_evaluations ev ON ev.attempt_id = ea.id AND ev.question_id = ans.question_id
     WHERE ea.student_id = ? AND ea.status IN ('Submitted', 'AutoSubmitted', 'Evaluated') ${attPubFilter}
     GROUP BY qb.chapter_name, qb.topic_name
     ORDER BY (SUM(COALESCE(ev.marks_awarded, ans.auto_marks, 0)) / NULLIF(SUM(eq.marks), 0)) ASC`,
    [studentDbId]
  );

  const topics = (
    topicRows as Array<{
      chapter_name: string;
      topic_name: string | null;
      questions_attempted: number;
      scored_marks: string;
      max_marks: string;
    }>
  ).map((t) => {
    const maxM = Number(t.max_marks) || 1;
    const acc = Math.max(0, Math.round((Number(t.scored_marks) / maxM) * 1000) / 10);
    const classification: 'Strong' | 'Needs Revision' | 'Weak' =
      acc >= 75 ? 'Strong' : acc >= 50 ? 'Needs Revision' : 'Weak';
    return {
      chapter_name: t.chapter_name,
      topic_name: t.topic_name,
      questions_attempted: Number(t.questions_attempted),
      accuracy_percentage: acc,
      classification,
    };
  });

  const hasTopicData = topics.length > 0;
  const topicAnalysis = {
    hasTopicData,
    message: hasTopicData
      ? null
      : 'Insufficient topic-level data. Topic insights appear once question-level online tests are attempted.',
    topics,
  };

  // Data-driven suggestions (never fabricated)
  const suggestions: string[] = [];
  for (const s of subjectAnalysis.filter((x) => x.strength === 'Weak')) {
    suggestions.push(
      `Focus on ${s.subject_name} (current average: ${s.average_percentage}%). Schedule extra practice sessions.`
    );
  }
  for (const t of topics.filter((x) => x.classification === 'Weak').slice(0, 3)) {
    const label = t.topic_name ? `${t.chapter_name} — ${t.topic_name}` : t.chapter_name;
    suggestions.push(
      `Revise weak topic "${label}" (${t.accuracy_percentage}% accuracy across ${t.questions_attempted} question(s)).`
    );
  }
  if (attendancePercentage !== null && attendancePercentage < 75 && averagePercentage < 60) {
    suggestions.push(
      `Attendance is ${attendancePercentage}%. Improving class regularity is recommended to boost exam scores.`
    );
  }
  if (trendStatus === 'declined' && trendDelta !== null) {
    suggestions.push(
      `Latest test percentage dropped by ${Math.abs(trendDelta)}% compared to the previous test. Review recent mistakes.`
    );
  } else if (trendStatus === 'improved' && trendDelta !== null) {
    suggestions.push(
      `Great progress! Latest test score improved by +${trendDelta}% compared to the previous test.`
    );
  }
  if (suggestions.length === 0 && totalExams > 0) {
    suggestions.push('Performance is consistent. Continue regular practice and mock tests.');
  }

  return {
    student,
    overview: {
      totalExams,
      averagePercentage,
      highestPercentage,
      lowestPercentage,
      passCount,
      failCount,
      absentCount,
      trendStatus,
      trendDelta,
      attendancePercentage,
    },
    examHistory: history.reverse(),
    subjectAnalysis,
    topicAnalysis,
    suggestions,
  };
}

export async function getBatchPerformanceAnalytics(batchId: number) {
  const [batchRows] = await pool.query(
    `SELECT b.id, b.batch_code, b.name, c.name AS course_name
     FROM batches b INNER JOIN courses c ON c.id = b.course_id
     WHERE b.id = ? AND b.deleted_at IS NULL LIMIT 1`,
    [batchId]
  );
  const batch = (batchRows as Array<Record<string, unknown>>)[0] ?? null;
  if (!batch) return null;

  const [[summary]] = (await pool.query(
    `SELECT COUNT(DISTINCT rs.student_id) AS students_evaluated,
            COUNT(rs.id) AS total_records,
            ROUND(AVG(rs.percentage), 2) AS class_average,
            MAX(rs.percentage) AS highest_percentage,
            MIN(rs.percentage) AS lowest_percentage,
            SUM(CASE WHEN rs.result_status = 'Pass' THEN 1 ELSE 0 END) AS pass_count,
            SUM(CASE WHEN rs.result_status = 'Fail' THEN 1 ELSE 0 END) AS fail_count
     FROM result_summaries rs
     WHERE rs.batch_id = ? AND rs.result_status != 'Absent'`,
    [batchId]
  )) as [
    Array<{
      students_evaluated: number;
      total_records: number;
      class_average: string | null;
      highest_percentage: string | null;
      lowest_percentage: string | null;
      pass_count: number;
      fail_count: number;
    }>,
    unknown,
  ];

  const [subjectAverages] = await pool.query(
    `SELECT COALESCE(s.name, 'General / Combined') AS subject_name,
            ROUND(AVG(((em.marks_obtained + em.grace_marks) / NULLIF(em.max_marks, 0)) * 100), 2) AS average_percentage,
            COUNT(em.id) AS entries_count
     FROM exam_marks em
     LEFT JOIN subjects s ON s.id = em.subject_id
     WHERE em.batch_id = ? AND em.attendance_status = 'Present'
     GROUP BY COALESCE(s.name, 'General / Combined')
     ORDER BY average_percentage ASC`,
    [batchId]
  );

  const [studentRows] = await pool.query(
    `SELECT st.id AS student_db_id, st.student_id AS student_code, st.full_name,
            COUNT(rs.id) AS exams_count,
            ROUND(AVG(rs.percentage), 2) AS avg_percentage,
            SUM(CASE WHEN rs.result_status = 'Fail' THEN 1 ELSE 0 END) AS fail_count
     FROM result_summaries rs
     INNER JOIN students st ON st.id = rs.student_id
     WHERE rs.batch_id = ? AND st.deleted_at IS NULL
     GROUP BY st.id, st.student_id, st.full_name
     ORDER BY avg_percentage ASC`,
    [batchId]
  );

  const supportStudents = (
    studentRows as Array<{
      student_db_id: number;
      student_code: string;
      full_name: string;
      avg_percentage: string;
      fail_count: number;
    }>
  ).filter((s) => Number(s.avg_percentage) < 50 || Number(s.fail_count) > 0);

  const [topicRows] = await pool.query(
    `SELECT qb.chapter_name, qb.topic_name,
            COUNT(ans.id) AS attempts,
            ROUND((SUM(COALESCE(ev.marks_awarded, ans.auto_marks, 0)) / NULLIF(SUM(eq.marks), 0)) * 100, 1) AS accuracy_percentage
     FROM exam_answers ans
     INNER JOIN exam_attempts ea ON ea.id = ans.attempt_id
     INNER JOIN exams ex ON ex.id = ea.exam_id
     INNER JOIN exam_questions eq ON eq.exam_id = ea.exam_id AND eq.paper_set = ea.paper_set AND eq.question_id = ans.question_id
     INNER JOIN question_bank qb ON qb.id = ans.question_id
     LEFT JOIN exam_evaluations ev ON ev.attempt_id = ea.id AND ev.question_id = ans.question_id
     WHERE ex.batch_id = ? AND ea.status IN ('Submitted', 'AutoSubmitted', 'Evaluated')
     GROUP BY qb.chapter_name, qb.topic_name
     ORDER BY accuracy_percentage ASC`,
    [batchId]
  );

  const recommendations: string[] = [];
  for (const subj of subjectAverages as Array<{ subject_name: string; average_percentage: string }>) {
    if (Number(subj.average_percentage) < 55) {
      recommendations.push(
        `Class average in ${subj.subject_name} is ${subj.average_percentage}%. Consider a dedicated revision session.`
      );
    }
  }
  if (supportStudents.length > 0) {
    recommendations.push(
      `${supportStudents.length} student(s) in this batch have an average below 50% or failed an exam and need extra support.`
    );
  }

  return {
    batch,
    summary: {
      studentsEvaluated: Number(summary?.students_evaluated ?? 0),
      classAverage: Number(summary?.class_average ?? 0),
      highestPercentage: Number(summary?.highest_percentage ?? 0),
      lowestPercentage: Number(summary?.lowest_percentage ?? 0),
      passCount: Number(summary?.pass_count ?? 0),
      failCount: Number(summary?.fail_count ?? 0),
    },
    subjectAverages,
    supportStudents,
    allStudents: studentRows,
    topicStats: topicRows,
    recommendations,
  };
}
