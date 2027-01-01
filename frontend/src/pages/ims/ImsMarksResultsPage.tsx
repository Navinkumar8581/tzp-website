import { FormEvent, useCallback, useEffect, useState } from 'react';
import { Award, Calculator, Download, Edit3, Eye, EyeOff, Save, X } from 'lucide-react';
import { apiRequest } from '../../services/apiClient';
import { useAuth } from '../../context/AuthContext';
import { ErrorBanner, LoadingState } from '../../components/common/StateViews';
import { ReportCardModal, ReportCardSubject, ReportCardSummary } from '../../components/ims/ReportCardModal';
import { usePageMeta } from '../../hooks/usePageMeta';

interface SheetStudent {
  student_db_id: number;
  student_code: string;
  full_name: string;
  batch_id: number;
  mark_id: number | null;
  marks_obtained: string | null;
  grace_marks: string | null;
  attendance_status: 'Present' | 'Absent' | 'Exempted' | null;
  remarks: string | null;
  mark_status: string | null;
}

interface MeritRow extends ReportCardSummary {
  id: number;
  is_published: number;
}

export function ImsMarksResultsPage() {
  const { user } = useAuth();
  const [tab, setTab] = useState<'entry' | 'merit' | 'reports'>('entry');

  const [exams, setExams] = useState<
    Array<{ id: number; exam_code: string; title: string; total_marks: string; passing_marks: string; results_published: number }>
  >([]);
  const [batches, setBatches] = useState<Array<{ id: number; name: string }>>([]);
  const [subjects, setSubjects] = useState<Array<{ id: number; name: string }>>([]);

  const [examId, setExamId] = useState('');
  const [batchId, setBatchId] = useState('');
  const [subjectId, setSubjectId] = useState('');

  const [students, setStudents] = useState<SheetStudent[]>([]);
  const [inputs, setInputs] = useState<
    Record<number, { marks: string; grace: string; att: 'Present' | 'Absent' | 'Exempted'; remarks: string }>
  >({});

  const [meritList, setMeritList] = useState<MeritRow[]>([]);
  const [reportRows, setReportRows] = useState<Array<Record<string, unknown>>>([]);
  const [reportType, setReportType] = useState('exam');

  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  // Correction Modal
  const [corrTarget, setCorrTarget] = useState<SheetStudent | null>(null);
  const [corrMarks, setCorrMarks] = useState('');
  const [corrReason, setCorrReason] = useState('');

  // Report Card Modal
  const [reportCard, setReportCard] = useState<{
    summary: ReportCardSummary;
    subjects: ReportCardSubject[];
    template: Record<string, unknown> | null;
    institute: Record<string, string> | null;
  } | null>(null);

  usePageMeta('Marks & Results — TZP IMS');

  useEffect(() => {
    Promise.all([
      apiRequest<{ exams: typeof exams }>('/ims/exams'),
      apiRequest<{ batches: typeof batches }>('/ims/batches'),
      apiRequest<{ subjects: typeof subjects }>('/ims/subjects'),
    ])
      .then(([eRes, bRes, sRes]) => {
        setExams(eRes.data.exams);
        setBatches(bRes.data.batches);
        setSubjects(sRes.data.subjects);
        if (eRes.data.exams.length > 0) {
          setExamId(String(eRes.data.exams[0].id));
        }
      })
      .catch(() => {});
  }, []);

  const selectedExam = exams.find((e) => String(e.id) === examId);

  const loadSheet = useCallback(async () => {
    if (!examId) return;
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams({ examId });
      if (batchId) params.set('batchId', batchId);
      if (subjectId) params.set('subjectId', subjectId);
      const res = await apiRequest<{ students: SheetStudent[] }>(
        `/ims/results/marks/sheet?${params.toString()}`
      );
      setStudents(res.data.students);
      const init: typeof inputs = {};
      for (const s of res.data.students) {
        init[s.student_db_id] = {
          marks: s.marks_obtained ?? '0',
          grace: s.grace_marks ?? '0',
          att: s.attendance_status ?? 'Present',
          remarks: s.remarks ?? '',
        };
      }
      setInputs(init);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load marks sheet');
    } finally {
      setLoading(false);
    }
  }, [examId, batchId, subjectId]);

  const loadMeritList = useCallback(async () => {
    if (!examId) return;
    setLoading(true);
    try {
      const params = batchId ? `?batchId=${batchId}` : '';
      const res = await apiRequest<{ meritList: MeritRow[] }>(
        `/ims/results/exams/${examId}/merit-list${params}`
      );
      setMeritList(res.data.meritList);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load merit list');
    } finally {
      setLoading(false);
    }
  }, [examId, batchId]);

  const loadReports = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ type: reportType });
      if (examId) params.set('examId', examId);
      if (batchId) params.set('batchId', batchId);
      const res = await apiRequest<{ rows: Array<Record<string, unknown>> }>(
        `/ims/results/reports?${params.toString()}`
      );
      setReportRows(res.data.rows);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load report');
    } finally {
      setLoading(false);
    }
  }, [reportType, examId, batchId]);

  useEffect(() => {
    if (tab === 'entry') void loadSheet();
    else if (tab === 'merit') void loadMeritList();
    else void loadReports();
  }, [tab, loadSheet, loadMeritList, loadReports]);

  const handleSaveMarks = async (finalize: boolean) => {
    if (!examId || !selectedExam || students.length === 0) return;
    setSaving(true);
    setError('');
    setNotice('');
    try {
      await apiRequest('/ims/results/marks/entry', {
        method: 'POST',
        body: JSON.stringify({
          examId: Number(examId),
          batchId: batchId ? Number(batchId) : null,
          subjectId: subjectId ? Number(subjectId) : null,
          maxMarks: Number(selectedExam.total_marks),
          passingMarks: Number(selectedExam.passing_marks),
          finalize,
          records: students.map((s) => ({
            studentId: s.student_db_id,
            marksObtained: Number(inputs[s.student_db_id]?.marks || 0),
            graceMarks: Number(inputs[s.student_db_id]?.grace || 0),
            attendanceStatus: inputs[s.student_db_id]?.att || 'Present',
            remarks: inputs[s.student_db_id]?.remarks || null,
          })),
        }),
      });
      setNotice(finalize ? 'Marks finalized and results calculated.' : 'Draft marks saved.');
      await loadSheet();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save marks');
    } finally {
      setSaving(false);
    }
  };

  const handleCorrectSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!corrTarget?.mark_id) return;
    setError('');
    try {
      await apiRequest(`/ims/results/marks/${corrTarget.mark_id}/correct`, {
        method: 'PATCH',
        body: JSON.stringify({
          marksObtained: Number(corrMarks),
          reason: corrReason,
        }),
      });
      setCorrTarget(null);
      setCorrReason('');
      setNotice('Marks corrected and ranks recalculated.');
      await loadSheet();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to correct marks');
    }
  };

  const handleCalculate = async () => {
    if (!examId) return;
    setError('');
    try {
      const res = await apiRequest<{ processedCount: number }>(
        `/ims/results/exams/${examId}/calculate`,
        { method: 'POST' }
      );
      setNotice(`Calculated results & ranks for ${res.data.processedCount} student(s).`);
      await loadMeritList();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Calculation failed');
    }
  };

  const handlePublish = async (publish: boolean) => {
    if (!examId) return;
    setError('');
    try {
      await apiRequest(`/ims/results/exams/${examId}/publish`, {
        method: 'POST',
        body: JSON.stringify({
          batchId: batchId ? Number(batchId) : null,
          isPublished: publish,
        }),
      });
      setNotice(publish ? 'Results published to students & parents.' : 'Results unpublished.');
      await loadMeritList();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update publication');
    }
  };

  const openReportCard = async (studentId: number) => {
    if (!examId) return;
    try {
      const res = await apiRequest<NonNullable<typeof reportCard>>(
        `/ims/results/report-card/${examId}/${studentId}`
      );
      setReportCard(res.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load report card');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between print:hidden">
        <div>
          <h1 className="text-2xl font-extrabold text-[#101C3A]">Marks &amp; Result Management</h1>
          <p className="text-sm text-slate-600">
            Marks entry, validation, rank calculation, result publishing, and official report cards.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {(
            [
              ['entry', 'Marks Entry'],
              ['merit', 'Merit List & Publish'],
              ['reports', 'Result Reports'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              className={`rounded-xl px-4 py-2 text-xs font-extrabold cursor-pointer ${
                tab === key ? 'bg-[#101C3A] text-[#FFC928]' : 'bg-white border border-slate-200 text-[#101C3A]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {error && <ErrorBanner message={error} />}
      {notice && (
        <div className="rounded-xl border border-[#16A36A]/40 bg-[#16A36A]/10 px-4 py-3 text-xs font-bold text-[#101C3A]">
          {notice}
        </div>
      )}

      {/* Selectors */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 rounded-2xl border border-slate-200 bg-white p-4 print:hidden">
        <select
          value={examId}
          onChange={(e) => setExamId(e.target.value)}
          className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold"
        >
          <option value="">Select Examination</option>
          {exams.map((ex) => (
            <option key={ex.id} value={ex.id}>
              {ex.title} ({ex.exam_code}) — Max {ex.total_marks}
            </option>
          ))}
        </select>
        <select
          value={batchId}
          onChange={(e) => setBatchId(e.target.value)}
          className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold"
        >
          <option value="">All Batches</option>
          {batches.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name}
            </option>
          ))}
        </select>
        <select
          value={subjectId}
          onChange={(e) => setSubjectId(e.target.value)}
          className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold"
        >
          <option value="">Overall / Combined</option>
          {subjects.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
      </div>

      {/* TAB 1: MARKS ENTRY */}
      {tab === 'entry' && (
        <div className="space-y-4">
          {students.length > 0 && (
            <div className="flex flex-wrap justify-end gap-2">
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleSaveMarks(false)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-extrabold text-[#101C3A] cursor-pointer"
              >
                <Save className="h-4 w-4" />
                Save Draft
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleSaveMarks(true)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#F47721] px-4 py-2 text-xs font-extrabold text-white cursor-pointer"
              >
                <Calculator className="h-4 w-4" />
                Finalize &amp; Compute Results
              </button>
            </div>
          )}

          <div className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
            {loading ? (
              <div className="p-8">
                <LoadingState message="Loading marks sheet..." />
              </div>
            ) : students.length === 0 ? (
              <p className="p-10 text-center text-sm text-slate-500">
                No enrolled students found for the selected exam/batch.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 bg-slate-50 text-slate-500 uppercase">
                    <tr>
                      <th className="px-4 py-3">Student</th>
                      <th className="px-4 py-3">Attendance</th>
                      <th className="px-4 py-3">Marks (Max {selectedExam?.total_marks})</th>
                      {user?.role === 'ADMIN' && <th className="px-4 py-3">Grace Marks (0 if none)</th>}
                      <th className="px-4 py-3">Remarks</th>
                      <th className="px-4 py-3 text-right">Status / Correct</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {students.map((s) => {
                      const row = inputs[s.student_db_id] ?? {
                        marks: '0',
                        grace: '0',
                        att: 'Present',
                        remarks: '',
                      };
                      const locked = s.mark_status === 'Finalized';
                      return (
                        <tr key={s.student_db_id}>
                          <td className="px-4 py-3">
                            <p className="font-bold text-[#101C3A]">{s.full_name}</p>
                            <p className="font-mono text-[11px] text-slate-500">{s.student_code}</p>
                          </td>
                          <td className="px-4 py-3">
                            <select
                              disabled={locked}
                              value={row.att}
                              onChange={(e) =>
                                setInputs({
                                  ...inputs,
                                  [s.student_db_id]: {
                                    ...row,
                                    att: e.target.value as 'Present' | 'Absent' | 'Exempted',
                                  },
                                })
                              }
                              className="rounded-lg border border-slate-200 px-2 py-1 font-bold"
                            >
                              <option value="Present">Present</option>
                              <option value="Absent">Absent</option>
                              <option value="Exempted">Exempted</option>
                            </select>
                          </td>
                          <td className="px-4 py-3">
                            <input
                              type="number"
                              step="0.5"
                              disabled={locked || row.att !== 'Present'}
                              value={row.att === 'Present' ? row.marks : '0'}
                              onChange={(e) =>
                                setInputs({
                                  ...inputs,
                                  [s.student_db_id]: { ...row, marks: e.target.value },
                                })
                              }
                              className="w-24 rounded-lg border border-slate-300 px-2.5 py-1 font-bold"
                            />
                          </td>
                          {user?.role === 'ADMIN' && (
                            <td className="px-4 py-3">
                              <input
                                type="number"
                                min="0"
                                step="0.5"
                                disabled={locked || row.att !== 'Present'}
                                value={row.grace}
                                onChange={(e) =>
                                  setInputs({
                                    ...inputs,
                                    [s.student_db_id]: { ...row, grace: e.target.value },
                                  })
                                }
                                className="w-20 rounded-lg border border-slate-300 px-2 py-1"
                              />
                            </td>
                          )}
                          <td className="px-4 py-3">
                            <input
                              disabled={locked}
                              value={row.remarks}
                              onChange={(e) =>
                                setInputs({
                                  ...inputs,
                                  [s.student_db_id]: { ...row, remarks: e.target.value },
                                })
                              }
                              placeholder="Optional remark"
                              className="w-full rounded-lg border border-slate-200 px-2.5 py-1"
                            />
                          </td>
                          <td className="px-4 py-3 text-right">
                            {s.mark_id ? (
                              <button
                                type="button"
                                onClick={() => {
                                  setCorrTarget(s);
                                  setCorrMarks(s.marks_obtained ?? '0');
                                }}
                                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 hover:border-[#F47721] px-2.5 py-1 font-bold text-[#101C3A] cursor-pointer"
                              >
                                <Edit3 className="h-3 w-3 text-[#F47721]" />
                                Edit ({s.mark_status})
                              </button>
                            ) : (
                              <span className="text-slate-400">New</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: MERIT LIST & PUBLISHING */}
      {tab === 'merit' && (
        <div className="space-y-4">
          <div className="flex flex-wrap justify-end gap-2">
            <button
              type="button"
              onClick={() => void handleCalculate()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#101C3A] px-4 py-2 text-xs font-extrabold text-[#FFC928] cursor-pointer"
            >
              <Calculator className="h-4 w-4" />
              Recalculate Ranks
            </button>
            <button
              type="button"
              onClick={() => void handlePublish(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#16A36A] px-4 py-2 text-xs font-extrabold text-white cursor-pointer"
            >
              <Eye className="h-4 w-4" />
              Publish Results
            </button>
            <button
              type="button"
              onClick={() => void handlePublish(false)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-700 cursor-pointer"
            >
              <EyeOff className="h-4 w-4" />
              Unpublish
            </button>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
            {meritList.length === 0 ? (
              <p className="p-10 text-center text-sm text-slate-500">
                No calculated results yet. Enter &amp; finalize marks or click Recalculate Ranks.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 bg-slate-50 text-slate-500 uppercase">
                    <tr>
                      <th className="px-4 py-3">Rank</th>
                      <th className="px-4 py-3">Student</th>
                      <th className="px-4 py-3 text-right">Score</th>
                      <th className="px-4 py-3 text-right">%</th>
                      <th className="px-4 py-3">Grade / Result</th>
                      <th className="px-4 py-3">Visibility</th>
                      <th className="px-4 py-3 text-right">Report Card</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {meritList.map((m) => (
                      <tr key={m.id}>
                        <td className="px-4 py-3 font-extrabold text-[#F47721]">
                          {m.course_rank ? `#${m.course_rank}` : '—'}
                        </td>
                        <td className="px-4 py-3">
                          <p className="font-bold text-[#101C3A]">{m.student_name}</p>
                          <p className="font-mono text-[11px] text-slate-500">{m.student_code}</p>
                        </td>
                        <td className="px-4 py-3 text-right font-bold">
                          {m.total_obtained} / {m.total_max}
                        </td>
                        <td className="px-4 py-3 text-right font-bold">{m.percentage}%</td>
                        <td className="px-4 py-3">
                          <span className="font-bold">{m.grade}</span> •{' '}
                          <span
                            className={
                              m.result_status === 'Pass' ? 'text-[#16A36A] font-bold' : 'text-[#DC3545] font-bold'
                            }
                          >
                            {m.result_status}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          {m.is_published === 1 ? 'Published' : 'Hidden'}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            onClick={() => void openReportCard(m.student_id)}
                            className="inline-flex items-center gap-1 rounded-lg bg-[#101C3A] px-2.5 py-1 font-bold text-[#FFC928] cursor-pointer"
                          >
                            <Award className="h-3.5 w-3.5" />
                            Report Card
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: REPORTS */}
      {tab === 'reports' && (
        <div className="space-y-4">
          <div className="flex flex-wrap justify-between gap-2">
            <select
              value={reportType}
              onChange={(e) => setReportType(e.target.value)}
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold"
            >
              <option value="exam">Examination Result Report</option>
              <option value="pass_fail">Pass / Fail Report</option>
              <option value="absent">Absent Student Report</option>
            </select>
            <a
              href={`/api/v1/ims/results/export/excel?type=${reportType}&examId=${examId}&batchId=${batchId}`}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#16A36A] px-4 py-2 text-xs font-extrabold text-white"
            >
              <Download className="h-4 w-4" />
              Export Excel (CSV)
            </a>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
            {reportRows.length === 0 ? (
              <p className="p-10 text-center text-sm text-slate-500">No report rows available.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 bg-slate-50 text-slate-500 uppercase">
                    <tr>
                      {Object.keys(reportRows[0]).map((c) => (
                        <th key={c} className="px-4 py-3 whitespace-nowrap">
                          {c.replace(/_/g, ' ')}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {reportRows.map((r, idx) => (
                      <tr key={idx}>
                        {Object.keys(reportRows[0]).map((c) => (
                          <td key={c} className="px-4 py-2.5 whitespace-nowrap">
                            {String(r[c] ?? '—')}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Correction Modal */}
      {corrTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
            <div className="flex justify-between items-center mb-3">
              <h3 className="text-base font-extrabold text-[#101C3A]">
                Correct Marks — {corrTarget.full_name}
              </h3>
              <button type="button" onClick={() => setCorrTarget(null)}>
                <X className="h-5 w-5 text-slate-400" />
              </button>
            </div>
            <form onSubmit={handleCorrectSubmit} className="space-y-3 text-xs">
              <input
                type="number"
                step="0.5"
                required
                value={corrMarks}
                onChange={(e) => setCorrMarks(e.target.value)}
                placeholder="New Marks"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-bold"
              />
              <textarea
                required
                rows={2}
                value={corrReason}
                onChange={(e) => setCorrReason(e.target.value)}
                placeholder="Audit reason for marks correction *"
                className="w-full rounded-xl border border-slate-300 px-3 py-2"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setCorrTarget(null)}
                  className="rounded-xl border border-slate-200 px-4 py-2 font-bold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-[#F47721] px-4 py-2 font-extrabold text-white cursor-pointer"
                >
                  Save Correction
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {reportCard && (
        <ReportCardModal
          summary={reportCard.summary}
          subjects={reportCard.subjects}
          institute={reportCard.institute}
          template={reportCard.template}
          onClose={() => setReportCard(null)}
        />
      )}
    </div>
  );
}
