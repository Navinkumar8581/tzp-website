import { useCallback, useEffect, useState } from 'react';
import { Save } from 'lucide-react';
import { apiRequest } from '../../services/apiClient';
import { ErrorBanner, LoadingState } from '../../components/common/StateViews';
import { usePageMeta } from '../../hooks/usePageMeta';

type AttStatus = 'Present' | 'Absent' | 'Late' | 'Leave' | 'Holiday';

interface TeacherAttRow {
  teacher_id: number;
  teacher_code: string;
  full_name: string;
  phone: string;
  status: AttStatus | null;
  remarks: string | null;
}

interface TeacherMonthReport {
  teacher_id: number;
  teacher_code: string;
  full_name: string;
  total_days: number;
  present_days: number;
  late_days: number;
  absent_days: number;
  leave_days: number;
}

export function ImsTeacherAttendancePage() {
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [month, setMonth] = useState(new Date().toISOString().slice(0, 7));
  const [teachers, setTeachers] = useState<TeacherAttRow[]>([]);
  const [marks, setMarks] = useState<Record<number, { status: AttStatus; remarks: string }>>({});
  const [report, setReport] = useState<TeacherMonthReport[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  usePageMeta('Teacher Attendance — TZP IMS');

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [tRes, rRes] = await Promise.all([
        apiRequest<{ teachers: TeacherAttRow[] }>(`/ims/attendance/teachers?date=${date}`),
        apiRequest<{ report: TeacherMonthReport[] }>(`/ims/attendance/teachers/report?month=${month}`),
      ]);
      setTeachers(tRes.data.teachers);
      setReport(rRes.data.report);
      const init: Record<number, { status: AttStatus; remarks: string }> = {};
      for (const t of tRes.data.teachers) {
        init[t.teacher_id] = { status: t.status ?? 'Present', remarks: t.remarks ?? '' };
      }
      setMarks(init);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load teacher attendance');
    } finally {
      setLoading(false);
    }
  }, [date, month]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleSave = async () => {
    setSaving(true);
    setError('');
    setNotice('');
    try {
      await apiRequest('/ims/attendance/teachers/mark', {
        method: 'POST',
        body: JSON.stringify({
          attendanceDate: date,
          records: teachers.map((t) => ({
            teacherId: t.teacher_id,
            status: marks[t.teacher_id]?.status ?? 'Present',
            remarks: marks[t.teacher_id]?.remarks || null,
          })),
        }),
      });
      setNotice('Teacher attendance saved.');
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save teacher attendance');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-extrabold text-[#101C3A]">Teacher Attendance</h1>
          <p className="text-sm text-slate-600">
            Daily faculty attendance, late arrivals, leave tracking, and monthly report.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <input
            type="date"
            value={date}
            onChange={(e) => {
              setDate(e.target.value);
              setMonth(e.target.value.slice(0, 7));
            }}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold"
          />
          <button
            type="button"
            disabled={saving || teachers.length === 0}
            onClick={() => void handleSave()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#F47721] px-4 py-2 text-xs font-extrabold text-white cursor-pointer"
          >
            <Save className="h-4 w-4" />
            {saving ? 'Saving...' : 'Save Attendance'}
          </button>
        </div>
      </div>

      {error && <ErrorBanner message={error} />}
      {notice && (
        <div className="rounded-xl border border-[#16A36A]/40 bg-[#16A36A]/10 px-4 py-3 text-xs font-bold text-[#101C3A]">
          {notice}
        </div>
      )}

      <div className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
        {loading ? (
          <div className="p-8">
            <LoadingState message="Loading faculty list..." />
          </div>
        ) : teachers.length === 0 ? (
          <p className="p-8 text-center text-sm text-slate-500">No active teachers found.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Teacher</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Remarks</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {teachers.map((t) => (
                  <tr key={t.teacher_id}>
                    <td className="px-4 py-3">
                      <p className="font-bold text-[#101C3A]">{t.full_name}</p>
                      <p className="font-mono text-xs text-slate-500">{t.teacher_code}</p>
                    </td>
                    <td className="px-4 py-3">
                      <select
                        value={marks[t.teacher_id]?.status ?? 'Present'}
                        onChange={(e) =>
                          setMarks((prev) => ({
                            ...prev,
                            [t.teacher_id]: {
                              status: e.target.value as AttStatus,
                              remarks: prev[t.teacher_id]?.remarks ?? '',
                            },
                          }))
                        }
                        className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-bold"
                      >
                        {(['Present', 'Absent', 'Late', 'Leave', 'Holiday'] as AttStatus[]).map((s) => (
                          <option key={s} value={s}>
                            {s}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="px-4 py-3">
                      <input
                        type="text"
                        value={marks[t.teacher_id]?.remarks ?? ''}
                        onChange={(e) =>
                          setMarks((prev) => ({
                            ...prev,
                            [t.teacher_id]: {
                              status: prev[t.teacher_id]?.status ?? 'Present',
                              remarks: e.target.value,
                            },
                          }))
                        }
                        placeholder="Optional note"
                        className="w-full rounded-lg border border-slate-200 px-2.5 py-1 text-xs"
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Monthly Teacher Report */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-base font-extrabold text-[#101C3A]">
            Monthly Teacher Attendance Summary ({month})
          </h2>
          <input
            type="month"
            value={month}
            onChange={(e) => setMonth(e.target.value)}
            className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-bold"
          />
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 text-slate-500 uppercase">
              <tr>
                <th className="py-2">Teacher</th>
                <th className="py-2 text-center">Present</th>
                <th className="py-2 text-center">Late</th>
                <th className="py-2 text-center">Absent</th>
                <th className="py-2 text-center">Leave</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {report.map((r) => (
                <tr key={r.teacher_id}>
                  <td className="py-2.5 font-bold text-[#101C3A]">
                    {r.full_name} <span className="font-mono text-slate-400">({r.teacher_code})</span>
                  </td>
                  <td className="py-2.5 text-center font-bold text-[#16A36A]">{r.present_days}</td>
                  <td className="py-2.5 text-center font-bold text-amber-600">{r.late_days}</td>
                  <td className="py-2.5 text-center font-bold text-[#DC3545]">{r.absent_days}</td>
                  <td className="py-2.5 text-center font-bold text-[#101C3A]">{r.leave_days}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
