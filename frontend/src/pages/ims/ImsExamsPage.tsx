import { FormEvent, useCallback, useEffect, useState } from 'react';
import { CheckCircle2, ClipboardList, FileText, Plus, Printer, Sparkles, X } from 'lucide-react';
import { apiRequest } from '../../services/apiClient';
import { ErrorBanner, LoadingState } from '../../components/common/StateViews';
import { usePageMeta } from '../../hooks/usePageMeta';

interface ExamRow {
  id: number;
  exam_code: string;
  title: string;
  category: string;
  course_id: number;
  course_name: string;
  batch_name: string | null;
  test_mode: 'Online' | 'Offline';
  start_date: string;
  duration_minutes: number;
  total_marks: string;
  passing_marks: string;
  status: string;
  results_published: number;
  question_count: number;
  attempt_count: number;
}

export function ImsExamsPage() {
  const [dashboard, setDashboard] = useState<{
    summary: {
      totalQuestions: number;
      totalTests: number;
      scheduledTests: number;
      activeTests: number;
      completedTests: number;
      pendingEvaluations: number;
    };
  } | null>(null);
  const [exams, setExams] = useState<ExamRow[]>([]);
  const [courses, setCourses] = useState<Array<{ id: number; name: string }>>([]);
  const [batches, setBatches] = useState<Array<{ id: number; course_id: number; name: string }>>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  // Create Test Modal
  const [showCreate, setShowCreate] = useState(false);
  const [form, setForm] = useState({
    title: '',
    category: 'Weekly Test',
    courseId: '',
    batchId: '',
    testMode: 'Online' as 'Online' | 'Offline',
    startDate: new Date().toISOString().slice(0, 10),
    startTime: '10:00',
    endDate: new Date().toISOString().slice(0, 10),
    durationMinutes: '60',
    totalMarks: '20',
    passingMarks: '8',
    paperSetsCount: '1',
  });

  // Paper Viewer Modal
  const [paperData, setPaperData] = useState<{
    exam: ExamRow;
    set: string;
    includeAnswers: boolean;
    questions: Array<{
      question_order: number;
      marks: string;
      title: string;
      question_type: string;
      correct_answer_json?: unknown;
      options: Array<{ option_label: string; option_text: string; is_correct?: number }>;
    }>;
  } | null>(null);

  // Evaluation Modal
  const [attemptsExam, setAttemptsExam] = useState<ExamRow | null>(null);
  const [attempts, setAttempts] = useState<
    Array<{ id: number; student_code: string; student_name: string; status: string; total_score: string }>
  >([]);
  const [reviewAttempt, setReviewAttempt] = useState<{
    attempt: { id: number; student_name: string; exam_title: string };
    items: Array<{
      question_id: number;
      question_order: number;
      max_marks: string;
      question_type: string;
      title: string;
      student_answer: unknown;
      auto_marks: string;
      marks_awarded: string | null;
    }>;
  } | null>(null);
  const [evalMarks, setEvalMarks] = useState<Record<number, string>>({});

  usePageMeta('Tests & Examinations — TZP IMS');

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [dRes, eRes, cRes, bRes] = await Promise.all([
        apiRequest<NonNullable<typeof dashboard>>('/ims/exams/dashboard'),
        apiRequest<{ exams: ExamRow[] }>('/ims/exams'),
        apiRequest<{ courses: Array<{ id: number; name: string }> }>('/ims/courses?active=true'),
        apiRequest<{ batches: Array<{ id: number; course_id: number; name: string }> }>('/ims/batches'),
      ]);
      setDashboard(dRes.data);
      setExams(eRes.data.exams);
      setCourses(cRes.data.courses);
      setBatches(bRes.data.batches);
      if (cRes.data.courses.length > 0 && !form.courseId) {
        setForm((f) => ({ ...f, courseId: String(cRes.data.courses[0].id) }));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load exams');
    } finally {
      setLoading(false);
    }
  }, [form.courseId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleCreateExam = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      await apiRequest('/ims/exams', {
        method: 'POST',
        body: JSON.stringify({
          ...form,
          courseId: Number(form.courseId),
          batchId: form.batchId ? Number(form.batchId) : null,
          durationMinutes: Number(form.durationMinutes),
          totalMarks: Number(form.totalMarks),
          passingMarks: Number(form.passingMarks),
          paperSetsCount: Number(form.paperSetsCount),
          status: 'Active',
        }),
      });
      setShowCreate(false);
      setNotice('Test created and activated.');
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create test');
    }
  };

  const handleGeneratePaper = async (examId: number) => {
    setError('');
    try {
      const res = await apiRequest<{ sets: string[]; questionCount: number }>(
        `/ims/exams/${examId}/generate-paper`,
        {
          method: 'POST',
          body: JSON.stringify({ count: 10 }),
        }
      );
      setNotice(`Generated ${res.data.questionCount} questions for Set(s): ${res.data.sets.join(', ')}`);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to generate question paper');
    }
  };

  const openPaper = async (examId: number, includeAnswers: boolean) => {
    try {
      const res = await apiRequest<NonNullable<typeof paperData>>(
        `/ims/exams/${examId}/paper?set=A&includeAnswers=${includeAnswers}`
      );
      setPaperData(res.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load paper');
    }
  };

  const togglePublishResults = async (ex: ExamRow) => {
    try {
      await apiRequest(`/ims/exams/${ex.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ resultsPublished: ex.results_published !== 1 }),
      });
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update result visibility');
    }
  };

  const openAttempts = async (ex: ExamRow) => {
    setAttemptsExam(ex);
    try {
      const res = await apiRequest<{ attempts: typeof attempts }>(`/ims/exams/${ex.id}/attempts`);
      setAttempts(res.data.attempts);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load attempts');
    }
  };

  const openReview = async (attemptId: number) => {
    try {
      const res = await apiRequest<NonNullable<typeof reviewAttempt>>(
        `/ims/exams/attempts/${attemptId}/review`
      );
      setReviewAttempt(res.data);
      const init: Record<number, string> = {};
      for (const item of res.data.items) {
        init[item.question_id] = String(item.marks_awarded ?? item.auto_marks ?? '0');
      }
      setEvalMarks(init);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load attempt review');
    }
  };

  const submitEvaluation = async (finalize: boolean) => {
    if (!reviewAttempt) return;
    setError('');
    try {
      const evaluations = reviewAttempt.items.map((item) => ({
        questionId: item.question_id,
        marksAwarded: Number(evalMarks[item.question_id] || 0),
      }));
      await apiRequest(`/ims/exams/attempts/${reviewAttempt.attempt.id}/evaluate`, {
        method: 'POST',
        body: JSON.stringify({ finalize, evaluations }),
      });
      setReviewAttempt(null);
      if (attemptsExam) await openAttempts(attemptsExam);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Evaluation failed');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-extrabold text-[#101C3A]">Tests &amp; Examinations</h1>
          <p className="text-sm text-slate-600">
            Create online/offline tests, generate question papers, and evaluate student attempts.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowCreate(true)}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#F47721] hover:bg-[#D94506] px-4 py-2.5 text-xs font-extrabold text-white cursor-pointer"
        >
          <Plus className="h-4 w-4" />
          Create Test
        </button>
      </div>

      {error && <ErrorBanner message={error} />}
      {notice && (
        <div className="rounded-xl border border-[#16A36A]/40 bg-[#16A36A]/10 px-4 py-3 text-xs font-bold text-[#101C3A]">
          {notice}
        </div>
      )}

      {dashboard && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 text-xs">
          <div className="rounded-2xl border border-slate-200 bg-white p-4">
            <p className="text-slate-500 font-bold">Questions</p>
            <p className="text-2xl font-extrabold text-[#101C3A]">{dashboard.summary.totalQuestions}</p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4">
            <p className="text-slate-500 font-bold">Total Tests</p>
            <p className="text-2xl font-extrabold text-[#101C3A]">{dashboard.summary.totalTests}</p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4">
            <p className="text-slate-500 font-bold">Active</p>
            <p className="text-2xl font-extrabold text-[#16A36A]">{dashboard.summary.activeTests}</p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4">
            <p className="text-slate-500 font-bold">Scheduled</p>
            <p className="text-2xl font-extrabold text-[#F47721]">{dashboard.summary.scheduledTests}</p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4">
            <p className="text-slate-500 font-bold">Completed</p>
            <p className="text-2xl font-extrabold text-[#101C3A]">{dashboard.summary.completedTests}</p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4">
            <p className="text-slate-500 font-bold">Pending Eval</p>
            <p className="text-2xl font-extrabold text-[#DC3545]">{dashboard.summary.pendingEvaluations}</p>
          </div>
        </div>
      )}

      {/* Exams List */}
      <div className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
        {loading ? (
          <div className="p-8">
            <LoadingState message="Loading tests..." />
          </div>
        ) : exams.length === 0 ? (
          <p className="p-10 text-center text-sm text-slate-500">No tests created yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-slate-500 uppercase">
                <tr>
                  <th className="px-4 py-3">Test</th>
                  <th className="px-4 py-3">Course / Batch</th>
                  <th className="px-4 py-3">Mode / Marks</th>
                  <th className="px-4 py-3">Questions</th>
                  <th className="px-4 py-3">Results</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {exams.map((ex) => (
                  <tr key={ex.id}>
                    <td className="px-4 py-3">
                      <p className="font-bold text-[#101C3A]">{ex.title}</p>
                      <p className="font-mono text-[11px] text-slate-500">
                        {ex.exam_code} • {ex.category}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-semibold">{ex.course_name}</p>
                      <p className="text-slate-500">{ex.batch_name || 'All Batches'}</p>
                    </td>
                    <td className="px-4 py-3">
                      <span className="font-bold text-[#F47721]">{ex.test_mode}</span> • {ex.total_marks} marks
                    </td>
                    <td className="px-4 py-3 font-bold">{ex.question_count} Qs</td>
                    <td className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() => void togglePublishResults(ex)}
                        className={`rounded-full px-2.5 py-0.5 text-[10px] font-extrabold cursor-pointer ${
                          ex.results_published === 1
                            ? 'bg-[#16A36A]/15 text-[#16A36A]'
                            : 'bg-slate-200 text-slate-600'
                        }`}
                      >
                        {ex.results_published === 1 ? 'Published' : 'Hidden'}
                      </button>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex flex-wrap gap-1 justify-end">
                        <button
                          type="button"
                          onClick={() => void handleGeneratePaper(ex.id)}
                          className="inline-flex items-center gap-1 rounded-lg bg-[#101C3A] px-2.5 py-1 font-bold text-[#FFC928] cursor-pointer"
                        >
                          <Sparkles className="h-3 w-3" />
                          Generate
                        </button>
                        <button
                          type="button"
                          onClick={() => void openPaper(ex.id, false)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 font-bold cursor-pointer"
                        >
                          <FileText className="h-3 w-3" />
                          Paper
                        </button>
                        <button
                          type="button"
                          onClick={() => void openPaper(ex.id, true)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 font-bold cursor-pointer"
                        >
                          <CheckCircle2 className="h-3 w-3" />
                          Key
                        </button>
                        <button
                          type="button"
                          onClick={() => void openAttempts(ex)}
                          className="inline-flex items-center gap-1 rounded-lg bg-[#F47721] px-2.5 py-1 font-bold text-white cursor-pointer"
                        >
                          <ClipboardList className="h-3 w-3" />
                          Evaluate ({ex.attempt_count})
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Create Test Modal */}
      {showCreate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl">
            <div className="flex justify-between items-center mb-4">
              <h2 className="text-lg font-extrabold text-[#101C3A]">Create Test / Examination</h2>
              <button type="button" onClick={() => setShowCreate(false)}>
                <X className="h-5 w-5 text-slate-400" />
              </button>
            </div>
            <form onSubmit={handleCreateExam} className="space-y-3 text-xs">
              <input
                required
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                placeholder="Test Title *"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
              <div className="grid grid-cols-2 gap-3">
                <select
                  value={form.courseId}
                  onChange={(e) => setForm({ ...form, courseId: e.target.value, batchId: '' })}
                  className="rounded-xl border border-slate-300 px-3 py-2"
                >
                  {courses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
                <select
                  value={form.batchId}
                  onChange={(e) => setForm({ ...form, batchId: e.target.value })}
                  className="rounded-xl border border-slate-300 px-3 py-2"
                >
                  <option value="">All Batches</option>
                  {batches
                    .filter((b) => !form.courseId || b.course_id === Number(form.courseId))
                    .map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                </select>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <select
                  value={form.testMode}
                  onChange={(e) => setForm({ ...form, testMode: e.target.value as 'Online' | 'Offline' })}
                  className="rounded-xl border border-slate-300 px-3 py-2"
                >
                  <option value="Online">Online</option>
                  <option value="Offline">Offline</option>
                </select>
                <input
                  type="number"
                  min="5"
                  value={form.durationMinutes}
                  onChange={(e) => setForm({ ...form, durationMinutes: e.target.value })}
                  placeholder="Duration (min)"
                  className="rounded-xl border border-slate-300 px-3 py-2"
                />
                <input
                  type="number"
                  min="1"
                  value={form.totalMarks}
                  onChange={(e) => setForm({ ...form, totalMarks: e.target.value })}
                  placeholder="Total Marks"
                  className="rounded-xl border border-slate-300 px-3 py-2"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCreate(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 font-bold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-[#F47721] px-5 py-2 font-extrabold text-white cursor-pointer"
                >
                  Create Test
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Printable Paper / Answer Key Modal */}
      {paperData && (
        <div className="ims-print-modal fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 print:static print:bg-white print:p-0">
          <div className="w-full max-w-3xl max-h-[90vh] flex flex-col rounded-2xl bg-white shadow-2xl overflow-hidden print:max-w-none print:max-h-none print:rounded-none print:shadow-none print:overflow-visible">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-3 print:hidden">
              <h3 className="text-sm font-extrabold text-[#101C3A]">
                {paperData.includeAnswers ? 'Teacher Answer Key' : 'Student Question Paper'} — Set{' '}
                {paperData.set}
              </h3>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1 rounded-lg bg-[#F47721] px-3 py-1.5 text-xs font-extrabold text-white cursor-pointer"
                >
                  <Printer className="h-3.5 w-3.5" />
                  Print / PDF
                </button>
                <button type="button" onClick={() => setPaperData(null)}>
                  <X className="h-5 w-5 text-slate-400" />
                </button>
              </div>
            </div>
            <div className="flex-1 overflow-y-auto p-6 space-y-4 text-xs">
              <div className="text-center border-b border-slate-300 pb-3">
                <h2 className="text-lg font-extrabold text-[#101C3A]">Tech Zen पाठशाला (TZP)</h2>
                <p className="font-bold">
                  {paperData.exam.title} ({paperData.exam.exam_code}) • Set {paperData.set}
                </p>
                <p className="text-slate-600">
                  Duration: {paperData.exam.duration_minutes} mins • Max Marks: {paperData.exam.total_marks}
                </p>
              </div>
              {paperData.questions.map((q) => (
                <div key={q.question_order} className="space-y-1.5 border-b border-slate-100 pb-3">
                  <p className="font-bold text-[#101C3A]">
                    Q{q.question_order}. {q.title}{' '}
                    <span className="text-slate-500 font-normal">[{q.marks} marks]</span>
                  </p>
                  {q.options.length > 0 && (
                    <div className="grid grid-cols-2 gap-1 pl-4">
                      {q.options.map((o) => (
                        <p key={o.option_label} className={o.is_correct ? 'font-bold text-[#16A36A]' : ''}>
                          ({o.option_label}) {o.option_text}
                        </p>
                      ))}
                    </div>
                  )}
                  {paperData.includeAnswers && q.correct_answer_json !== undefined && (
                    <p className="pl-4 font-bold text-[#16A36A]">
                      Answer: {String(q.correct_answer_json)}
                    </p>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Attempts & Evaluation Modal */}
      {attemptsExam && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-2xl max-h-[85vh] flex flex-col rounded-2xl bg-white shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <h3 className="text-base font-extrabold text-[#101C3A]">
                Attempts — {attemptsExam.title}
              </h3>
              <button type="button" onClick={() => setAttemptsExam(null)}>
                <X className="h-5 w-5 text-slate-400" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-6 space-y-2 text-xs">
              {attempts.length === 0 ? (
                <p className="text-slate-500">No student attempts yet.</p>
              ) : (
                attempts.map((a) => (
                  <div
                    key={a.id}
                    className="flex items-center justify-between rounded-xl border border-slate-200 p-3"
                  >
                    <div>
                      <p className="font-bold text-[#101C3A]">
                        {a.student_name} ({a.student_code})
                      </p>
                      <p className="text-slate-500">
                        Status: {a.status} • Score: {a.total_score}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void openReview(a.id)}
                      className="rounded-lg bg-[#101C3A] px-3 py-1.5 font-bold text-[#FFC928] cursor-pointer"
                    >
                      Review &amp; Grade
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Review & Grade Attempt Modal */}
      {reviewAttempt && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-3xl max-h-[90vh] flex flex-col rounded-2xl bg-white shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <h3 className="text-base font-extrabold text-[#101C3A]">
                Evaluate: {reviewAttempt.attempt.student_name}
              </h3>
              <button type="button" onClick={() => setReviewAttempt(null)}>
                <X className="h-5 w-5 text-slate-400" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-6 space-y-3 text-xs">
              {reviewAttempt.items.map((item) => (
                <div key={item.question_id} className="rounded-xl border border-slate-200 p-3 space-y-1.5">
                  <p className="font-bold text-[#101C3A]">
                    Q{item.question_order}. {item.title} (Max: {item.max_marks})
                  </p>
                  <p className="text-slate-600">
                    Student Answer: <span className="font-bold">{JSON.stringify(item.student_answer)}</span>
                  </p>
                  <div className="flex items-center gap-2">
                    <label className="font-bold">Marks Awarded:</label>
                    <input
                      type="number"
                      min="0"
                      max={item.max_marks}
                      step="0.5"
                      value={evalMarks[item.question_id] ?? '0'}
                      onChange={(e) =>
                        setEvalMarks({ ...evalMarks, [item.question_id]: e.target.value })
                      }
                      className="w-24 rounded-lg border border-slate-300 px-2 py-1 font-bold"
                    />
                  </div>
                </div>
              ))}
            </div>
            <div className="flex justify-end gap-2 border-t border-slate-200 px-6 py-4 bg-slate-50">
              <button
                type="button"
                onClick={() => void submitEvaluation(false)}
                className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-bold cursor-pointer"
              >
                Save Draft
              </button>
              <button
                type="button"
                onClick={() => void submitEvaluation(true)}
                className="rounded-xl bg-[#16A36A] px-5 py-2 text-xs font-extrabold text-white cursor-pointer"
              >
                Finalize Evaluation
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
