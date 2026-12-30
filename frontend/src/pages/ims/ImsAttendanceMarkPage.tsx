import { FormEvent, useCallback, useEffect, useState } from 'react';
import { CheckCheck, Edit3, Lock, Save, Unlock, X } from 'lucide-react';
import { apiRequest } from '../../services/apiClient';
import { useAuth } from '../../context/AuthContext';
import { ErrorBanner, LoadingState } from '../../components/common/StateViews';
import { usePageMeta } from '../../hooks/usePageMeta';

type AttStatus = 'Present' | 'Absent' | 'Late' | 'Leave' | 'Holiday';

interface SheetStudent {
  student_db_id: number;
  student_id: string;
  full_name: string;
  mobile: string;
  attendance_id: number | null;
  status: AttStatus | null;
  remarks: string | null;
}

const STATUS_OPTIONS: AttStatus[] = ['Present', 'Absent', 'Late', 'Leave', 'Holiday'];

const STATUS_PILL: Record<AttStatus, string> = {
  Present: 'bg-[#16A36A] text-white',
  Absent: 'bg-[#DC3545] text-white',
  Late: 'bg-[#FFC928] text-[#101C3A]',
  Leave: 'bg-[#101C3A] text-white',
  Holiday: 'bg-slate-600 text-white',
};

export function ImsAttendanceMarkPage() {
  const { user, hasPermission } = useAuth();
  const [batches, setBatches] = useState<Array<{ id: number; name: string; course_name: string }>>([]);
  const [subjects, setSubjects] = useState<Array<{ id: number; name: string }>>([]);
  const [batchId, setBatchId] = useState('');
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [periodNumber, setPeriodNumber] = useState('1');
  const [subjectId, setSubjectId] = useState('');

  const [students, setStudents] = useState<SheetStudent[]>([]);
  const [marks, setMarks] = useState<Record<number, { status: AttStatus; remarks: string }>>({});
  const [session, setSession] = useState<{ id: number; is_locked: number } | null>(null);
  const [holiday, setHoliday] = useState<{ title: string } | null>(null);

  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  // Individual Correction Modal
  const [correctTarget, setCorrectTarget] = useState<SheetStudent | null>(null);
  const [correctStatus, setCorrectStatus] = useState<AttStatus>('Present');
  const [correctReason, setCorrectReason] = useState('');

  usePageMeta('Mark Attendance — TZP IMS');

  useEffect(() => {
    Promise.all([
      apiRequest<{ batches: Array<{ id: number; name: string; course_name: string }> }>(
        '/ims/batches?status=active'
      ),
      apiRequest<{ subjects: Array<{ id: number; name: string }> }>('/ims/subjects'),
    ])
      .then(([bRes, sRes]) => {
        setBatches(bRes.data.batches);
        setSubjects(sRes.data.subjects);
        if (bRes.data.batches.length > 0) {
          setBatchId(String(bRes.data.batches[0].id));
        }
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load batches'));
  }, []);

  const loadSheet = useCallback(async () => {
    if (!batchId) return;
    setLoading(true);
    setError('');
    setNotice('');
    try {
      const params = new URLSearchParams({
        batchId,
        date,
        periodNumber,
      });
      if (subjectId) params.set('subjectId', subjectId);
      const res = await apiRequest<{
        session: { id: number; is_locked: number } | null;
        holiday: { title: string } | null;
        students: SheetStudent[];
      }>(`/ims/attendance/sheet?${params.toString()}`);

      setSession(res.data.session);
      setHoliday(res.data.holiday);
      setStudents(res.data.students);

      const initial: Record<number, { status: AttStatus; remarks: string }> = {};
      for (const st of res.data.students) {
        initial[st.student_db_id] = {
          status: st.status ?? (res.data.holiday ? 'Holiday' : 'Present'),
          remarks: st.remarks ?? '',
        };
      }
      setMarks(initial);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load attendance sheet');
    } finally {
      setLoading(false);
    }
  }, [batchId, date, periodNumber, subjectId]);

  useEffect(() => {
    void loadSheet();
  }, [loadSheet]);

  const markAll = (status: AttStatus) => {
    setMarks((prev) => {
      const next = { ...prev };
      for (const st of students) {
        next[st.student_db_id] = {
          status,
          remarks: next[st.student_db_id]?.remarks ?? '',
        };
      }
      return next;
    });
  };

  const handleSave = async () => {
    if (!batchId || students.length === 0) return;
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const records = students.map((st) => ({
        studentId: st.student_db_id,
        status: marks[st.student_db_id]?.status ?? 'Present',
        remarks: marks[st.student_db_id]?.remarks || null,
      }));
      await apiRequest('/ims/attendance/mark', {
        method: 'POST',
        body: JSON.stringify({
          batchId: Number(batchId),
          attendanceDate: date,
          periodNumber: Number(periodNumber),
          subjectId: subjectId ? Number(subjectId) : null,
          records,
        }),
      });
      setNotice('Attendance saved successfully.');
      await loadSheet();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save attendance');
    } finally {
      setSaving(false);
    }
  };

  const toggleLock = async () => {
    if (!session) return;
    try {
      await apiRequest(
        `/ims/attendance/sessions/${session.id}/${session.is_locked === 1 ? 'unlock' : 'lock'}`,
        { method: 'POST' }
      );
      await loadSheet();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update session lock');
    }
  };

  const handleCorrectSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!correctTarget?.attendance_id) return;
    try {
      await apiRequest(`/ims/attendance/student/${correctTarget.attendance_id}/correct`, {
        method: 'PATCH',
        body: JSON.stringify({
          newStatus: correctStatus,
          reason: correctReason,
        }),
      });
      setCorrectTarget(null);
      setCorrectReason('');
      setNotice('Attendance corrected with audit trail.');
      await loadSheet();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to correct attendance');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-extrabold text-[#101C3A]">Mark Student Attendance</h1>
          <p className="text-sm text-slate-600">
            Session-wise, batch-wise, and period-wise attendance marking with audit protection.
          </p>
        </div>
        {session && user?.role === 'ADMIN' && (
          <button
            type="button"
            onClick={() => void toggleLock()}
            className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-extrabold cursor-pointer ${
              session.is_locked === 1
                ? 'bg-[#DC3545] text-white'
                : 'bg-[#101C3A] text-[#FFC928]'
            }`}
          >
            {session.is_locked === 1 ? <Unlock className="h-4 w-4" /> : <Lock className="h-4 w-4" />}
            {session.is_locked === 1 ? 'Unlock Session' : 'Lock Session'}
          </button>
        )}
      </div>

      {error && <ErrorBanner message={error} />}
      {notice && (
        <div className="rounded-xl border border-[#16A36A]/40 bg-[#16A36A]/10 px-4 py-3 text-xs font-bold text-[#101C3A]">
          {notice}
        </div>
      )}
      {holiday && (
        <div className="rounded-xl border border-[#FFC928] bg-[#FFF8EB] px-4 py-3 text-xs font-bold text-[#101C3A]">
          Holiday Configured: {holiday.title}
        </div>
      )}

      {/* Session Selectors */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 rounded-2xl border border-slate-200 bg-white p-4">
        <select
          value={batchId}
          onChange={(e) => setBatchId(e.target.value)}
          className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-semibold"
        >
          <option value="">Select Batch</option>
          {batches.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name} ({b.course_name})
            </option>
          ))}
        </select>
        <input
          type="date"
          value={date}
          onChange={(e) => setDate(e.target.value)}
          className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-semibold"
        />
        <select
          value={periodNumber}
          onChange={(e) => setPeriodNumber(e.target.value)}
          className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-semibold"
        >
          {[1, 2, 3, 4, 5, 6].map((p) => (
            <option key={p} value={p}>
              Period {p}
            </option>
          ))}
        </select>
        <select
          value={subjectId}
          onChange={(e) => setSubjectId(e.target.value)}
          className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-semibold"
        >
          <option value="">All / General Subject</option>
          {subjects.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
      </div>

      {/* Bulk Actions */}
      {students.length > 0 && session?.is_locked !== 1 && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => markAll('Present')}
              className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-[#16A36A] hover:bg-slate-50 cursor-pointer"
            >
              <CheckCheck className="h-3.5 w-3.5" />
              Mark All Present
            </button>
            <button
              type="button"
              onClick={() => markAll('Absent')}
              className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-[#DC3545] hover:bg-slate-50 cursor-pointer"
            >
              Mark All Absent
            </button>
          </div>
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSave()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#F47721] hover:bg-[#D94506] px-5 py-2.5 text-xs font-extrabold text-white shadow-sm cursor-pointer disabled:opacity-60"
          >
            <Save className="h-4 w-4" />
            {saving ? 'Saving...' : session ? 'Update Attendance' : 'Submit Attendance'}
          </button>
        </div>
      )}

      {/* Sheet Table */}
      <div className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
        {loading ? (
          <div className="p-8">
            <LoadingState message="Loading batch students..." />
          </div>
        ) : students.length === 0 ? (
          <p className="p-10 text-center text-sm text-slate-500">
            No active students enrolled in this batch on {date}.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Student</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Remarks</th>
                  {session && hasPermission('attendance.correct') && (
                    <th className="px-4 py-3 text-right">Correction</th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {students.map((st) => {
                  const current = marks[st.student_db_id]?.status ?? 'Present';
                  return (
                    <tr key={st.student_db_id}>
                      <td className="px-4 py-3">
                        <p className="font-bold text-[#101C3A]">{st.full_name}</p>
                        <p className="font-mono text-xs text-slate-500">{st.student_id}</p>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap gap-1.5">
                          {STATUS_OPTIONS.map((opt) => (
                            <button
                              key={opt}
                              type="button"
                              disabled={session?.is_locked === 1}
                              onClick={() =>
                                setMarks((prev) => ({
                                  ...prev,
                                  [st.student_db_id]: {
                                    status: opt,
                                    remarks: prev[st.student_db_id]?.remarks ?? '',
                                  },
                                }))
                              }
                              className={`rounded-lg px-2.5 py-1 text-[11px] font-extrabold transition-colors cursor-pointer ${
                                current === opt
                                  ? STATUS_PILL[opt]
                                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                              }`}
                            >
                              {opt}
                            </button>
                          ))}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <input
                          type="text"
                          disabled={session?.is_locked === 1}
                          value={marks[st.student_db_id]?.remarks ?? ''}
                          onChange={(e) =>
                            setMarks((prev) => ({
                              ...prev,
                              [st.student_db_id]: {
                                status: prev[st.student_db_id]?.status ?? 'Present',
                                remarks: e.target.value,
                              },
                            }))
                          }
                          placeholder="Optional note"
                          className="w-full rounded-lg border border-slate-200 px-2.5 py-1 text-xs"
                        />
                      </td>
                      {session && hasPermission('attendance.correct') && (
                        <td className="px-4 py-3 text-right">
                          {st.attendance_id && (
                            <button
                              type="button"
                              onClick={() => {
                                setCorrectTarget(st);
                                setCorrectStatus(st.status ?? 'Present');
                              }}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-bold text-[#101C3A] hover:border-[#F47721] cursor-pointer"
                            >
                              <Edit3 className="h-3 w-3" />
                              Correct
                            </button>
                          )}
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Correction Modal */}
      {correctTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-extrabold text-[#101C3A]">
                Correct Attendance — {correctTarget.full_name}
              </h3>
              <button type="button" onClick={() => setCorrectTarget(null)}>
                <X className="h-5 w-5 text-slate-400" />
              </button>
            </div>
            <form onSubmit={handleCorrectSubmit} className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-[#101C3A] mb-1">New Status</label>
                <select
                  value={correctStatus}
                  onChange={(e) => setCorrectStatus(e.target.value as AttStatus)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                >
                  {STATUS_OPTIONS.map((o) => (
                    <option key={o} value={o}>
                      {o}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-[#101C3A] mb-1">
                  Reason for Correction *
                </label>
                <textarea
                  required
                  rows={2}
                  value={correctReason}
                  onChange={(e) => setCorrectReason(e.target.value)}
                  placeholder="Explain why this attendance is being corrected..."
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCorrectTarget(null)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-[#F47721] px-4 py-2 text-xs font-extrabold text-white cursor-pointer"
                >
                  Save Correction
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
