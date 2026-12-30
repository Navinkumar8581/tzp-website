import { useCallback, useEffect, useState } from 'react';
import { Download, Printer } from 'lucide-react';
import { apiRequest } from '../../services/apiClient';
import { ErrorBanner, LoadingState } from '../../components/common/StateViews';
import { usePageMeta } from '../../hooks/usePageMeta';

export function ImsAttendanceReportsPage() {
  const [type, setType] = useState<'daily' | 'monthly' | 'absent'>('daily');
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [month, setMonth] = useState(new Date().toISOString().slice(0, 7));
  const [batchId, setBatchId] = useState('');
  const [courseId, setCourseId] = useState('');

  const [batches, setBatches] = useState<Array<{ id: number; name: string }>>([]);
  const [courses, setCourses] = useState<Array<{ id: number; name: string }>>([]);
  const [rows, setRows] = useState<Array<Record<string, unknown>>>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  usePageMeta('Attendance Reports — TZP IMS');

  useEffect(() => {
    Promise.all([
      apiRequest<{ batches: Array<{ id: number; name: string }> }>('/ims/batches'),
      apiRequest<{ courses: Array<{ id: number; name: string }> }>('/ims/courses'),
    ])
      .then(([bRes, cRes]) => {
        setBatches(bRes.data.batches);
        setCourses(cRes.data.courses);
      })
      .catch(() => {});
  }, []);

  const buildQuery = useCallback(() => {
    const params = new URLSearchParams({ type, date, month });
    if (batchId) params.set('batchId', batchId);
    if (courseId) params.set('courseId', courseId);
    return params.toString();
  }, [type, date, month, batchId, courseId]);

  const loadReport = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiRequest<{ rows: Array<Record<string, unknown>> }>(
        `/ims/attendance/reports?${buildQuery()}`
      );
      setRows(res.data.rows);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load report');
    } finally {
      setLoading(false);
    }
  }, [buildQuery]);

  useEffect(() => {
    void loadReport();
  }, [loadReport]);

  const exportUrl = `/api/v1/ims/attendance/export/excel?${buildQuery()}`;
  const columns = rows.length > 0 ? Object.keys(rows[0]) : [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between print:hidden">
        <div>
          <h1 className="text-2xl font-extrabold text-[#101C3A]">Attendance Reports &amp; Exports</h1>
          <p className="text-sm text-slate-600">
            Daily, monthly percentage, batch-wise, course-wise, and absentee reports.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <a
            href={exportUrl}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#16A36A] px-4 py-2 text-xs font-extrabold text-white shadow-sm"
          >
            <Download className="h-4 w-4" />
            Export Excel (CSV)
          </a>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#101C3A] px-4 py-2 text-xs font-extrabold text-[#FFC928] cursor-pointer"
          >
            <Printer className="h-4 w-4" />
            Print / Save PDF
          </button>
        </div>
      </div>

      {error && <ErrorBanner message={error} />}

      <div className="grid grid-cols-1 sm:grid-cols-5 gap-3 rounded-2xl border border-slate-200 bg-white p-4 print:hidden">
        <select
          value={type}
          onChange={(e) => setType(e.target.value as 'daily' | 'monthly' | 'absent')}
          className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold"
        >
          <option value="daily">Daily Attendance</option>
          <option value="monthly">Monthly Percentage</option>
          <option value="absent">Absentee Report</option>
        </select>
        {type === 'monthly' ? (
          <input
            type="month"
            value={month}
            onChange={(e) => setMonth(e.target.value)}
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold"
          />
        ) : (
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold"
          />
        )}
        <select
          value={courseId}
          onChange={(e) => setCourseId(e.target.value)}
          className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold"
        >
          <option value="">All Courses</option>
          {courses.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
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
        <button
          type="button"
          onClick={() => void loadReport()}
          className="rounded-xl bg-[#F47721] px-4 py-2 text-xs font-extrabold text-white cursor-pointer"
        >
          Generate
        </button>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
        {loading ? (
          <div className="p-8">
            <LoadingState message="Generating report..." />
          </div>
        ) : rows.length === 0 ? (
          <p className="p-10 text-center text-sm text-slate-500">
            No attendance records found for the selected filters.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-slate-500 uppercase">
                <tr>
                  {columns.map((col) => (
                    <th key={col} className="px-4 py-3 whitespace-nowrap">
                      {col.replace(/_/g, ' ')}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((r, idx) => (
                  <tr key={idx}>
                    {columns.map((col) => (
                      <td key={col} className="px-4 py-2.5 whitespace-nowrap">
                        {col === 'attendance_date' && r[col]
                          ? String(r[col]).slice(0, 10)
                          : String(r[col] ?? '—')}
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
  );
}
