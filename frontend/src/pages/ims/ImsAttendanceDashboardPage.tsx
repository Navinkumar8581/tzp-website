import { FormEvent, useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  BarChart3,
  CalendarDays,
  CheckCircle2,
  ClipboardCheck,
  FileSpreadsheet,
  Plus,
  Trash2,
  UserCheck,
  UserX,
  Users,
} from 'lucide-react';
import { apiRequest } from '../../services/apiClient';
import { useAuth } from '../../context/AuthContext';
import { ErrorBanner, LoadingState } from '../../components/common/StateViews';
import { usePageMeta } from '../../hooks/usePageMeta';

interface DashboardData {
  date: string;
  month: string;
  summary: {
    totalEnrolled: number;
    presentToday: number;
    lateToday: number;
    absentToday: number;
    leaveToday: number;
    totalMarkedToday: number;
    attendancePercentage: number;
  };
  batchSummary: Array<{
    batch_id: number;
    batch_code: string;
    batch_name: string;
    course_name: string;
    present_count: number;
    absent_count: number;
    leave_count: number;
    marked_count: number;
  }>;
  monthlyTrend: Array<{
    attendance_date: string;
    present_count: number;
    absent_count: number;
    total_count: number;
  }>;
}

interface HolidayRow {
  id: number;
  holiday_date: string;
  title: string;
  holiday_type: string;
}

export function ImsAttendanceDashboardPage() {
  const { user } = useAuth();
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [data, setData] = useState<DashboardData | null>(null);
  const [holidays, setHolidays] = useState<HolidayRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [holidayForm, setHolidayForm] = useState({
    holidayDate: new Date().toISOString().slice(0, 10),
    title: '',
    holidayType: 'institute',
  });

  usePageMeta('Attendance Dashboard — TZP IMS');

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [dRes, hRes] = await Promise.all([
        apiRequest<DashboardData>(`/ims/attendance/dashboard?date=${date}`),
        apiRequest<{ holidays: HolidayRow[] }>('/ims/attendance/holidays'),
      ]);
      setData(dRes.data);
      setHolidays(hRes.data.holidays);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load attendance dashboard');
    } finally {
      setLoading(false);
    }
  }, [date]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleAddHoliday = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      await apiRequest('/ims/attendance/holidays', {
        method: 'POST',
        body: JSON.stringify(holidayForm),
      });
      setHolidayForm({ ...holidayForm, title: '' });
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add holiday');
    }
  };

  const handleRemoveHoliday = async (id: number) => {
    try {
      await apiRequest(`/ims/attendance/holidays/${id}`, { method: 'DELETE' });
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to remove holiday');
    }
  };

  if (loading) return <LoadingState message="Loading Attendance Dashboard..." />;
  if (error && !data) return <ErrorBanner message={error} />;
  if (!data) return null;

  const basePath = user?.role === 'TEACHER' ? '/ims/teacher' : '/ims/admin';

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-extrabold text-[#101C3A]">Attendance Dashboard</h1>
          <p className="text-sm text-slate-600">
            Daily &amp; monthly attendance overview, batch summaries, and holiday calendar.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-[#101C3A]"
          />
          <Link
            to={`${basePath}/attendance/mark`}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#F47721] hover:bg-[#D94506] px-4 py-2 text-xs font-extrabold text-white shadow-sm"
          >
            <ClipboardCheck className="h-4 w-4" />
            Mark Attendance
          </Link>
          <Link
            to={`${basePath}/attendance/reports`}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#101C3A] px-4 py-2 text-xs font-extrabold text-[#FFC928]"
          >
            <FileSpreadsheet className="h-4 w-4" />
            Reports
          </Link>
        </div>
      </div>

      {error && <ErrorBanner message={error} />}

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <KpiCard label="Total Enrolled" value={data.summary.totalEnrolled} icon={Users} tone="navy" />
        <KpiCard
          label="Present Today"
          value={data.summary.presentToday + data.summary.lateToday}
          sub={`${data.summary.lateToday} late`}
          icon={UserCheck}
          tone="green"
        />
        <KpiCard label="Absent Today" value={data.summary.absentToday} icon={UserX} tone="red" />
        <KpiCard label="On Leave" value={data.summary.leaveToday} icon={CalendarDays} tone="yellow" />
        <KpiCard
          label="Attendance %"
          value={`${data.summary.attendancePercentage}%`}
          sub={`${data.summary.totalMarkedToday} marked`}
          icon={CheckCircle2}
          tone="orange"
        />
      </div>

      {/* Batch-wise Summary & Monthly Trend */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <h2 className="text-base font-extrabold text-[#101C3A] mb-3">
            Batch-wise Attendance ({data.date})
          </h2>
          {data.batchSummary.length === 0 ? (
            <p className="text-xs text-slate-500 py-6 text-center">No active batches found.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 text-slate-500 uppercase">
                  <tr>
                    <th className="py-2">Batch</th>
                    <th className="py-2 text-center">Present</th>
                    <th className="py-2 text-center">Absent</th>
                    <th className="py-2 text-center">Leave</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.batchSummary.map((b) => (
                    <tr key={b.batch_id}>
                      <td className="py-2.5">
                        <p className="font-bold text-[#101C3A]">{b.batch_name}</p>
                        <p className="text-[11px] text-slate-500">{b.course_name}</p>
                      </td>
                      <td className="py-2.5 text-center font-bold text-[#16A36A]">{b.present_count}</td>
                      <td className="py-2.5 text-center font-bold text-[#DC3545]">{b.absent_count}</td>
                      <td className="py-2.5 text-center font-bold text-amber-600">{b.leave_count}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Monthly Trend Bar Chart */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <h2 className="text-base font-extrabold text-[#101C3A] flex items-center gap-2 mb-3">
            <BarChart3 className="h-4 w-4 text-[#F47721]" />
            Monthly Attendance Trend ({data.month})
          </h2>
          {data.monthlyTrend.length === 0 ? (
            <p className="text-xs text-slate-500 py-8 text-center">
              No attendance marked in {data.month} yet.
            </p>
          ) : (
            <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
              {data.monthlyTrend.map((row) => {
                const total = Number(row.total_count) || 1;
                const pct = Math.round((Number(row.present_count) / total) * 100);
                return (
                  <div key={row.attendance_date} className="space-y-1 text-xs">
                    <div className="flex justify-between font-semibold">
                      <span className="text-[#101C3A]">{String(row.attendance_date).slice(0, 10)}</span>
                      <span className="text-slate-600">
                        {row.present_count}/{row.total_count} ({pct}%)
                      </span>
                    </div>
                    <div className="h-2.5 w-full rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#F47721]"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Holidays */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
        <h2 className="text-base font-extrabold text-[#101C3A]">Holidays &amp; Non-Working Days</h2>
        {user?.role === 'ADMIN' && (
          <form onSubmit={handleAddHoliday} className="flex flex-col sm:flex-row gap-2">
            <input
              type="date"
              required
              value={holidayForm.holidayDate}
              onChange={(e) => setHolidayForm({ ...holidayForm, holidayDate: e.target.value })}
              className="rounded-xl border border-slate-300 px-3 py-2 text-xs"
            />
            <input
              required
              value={holidayForm.title}
              onChange={(e) => setHolidayForm({ ...holidayForm, title: e.target.value })}
              placeholder="Holiday title (e.g. Republic Day)"
              className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-xs"
            />
            <select
              value={holidayForm.holidayType}
              onChange={(e) => setHolidayForm({ ...holidayForm, holidayType: e.target.value })}
              className="rounded-xl border border-slate-300 px-3 py-2 text-xs"
            >
              <option value="institute">Institute Holiday</option>
              <option value="public">Public Holiday</option>
              <option value="exam_prep">Exam Prep Leave</option>
            </select>
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-1 rounded-xl bg-[#101C3A] px-4 py-2 text-xs font-extrabold text-[#FFC928] cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Holiday
            </button>
          </form>
        )}
        <div className="flex flex-wrap gap-2">
          {holidays.length === 0 ? (
            <p className="text-xs text-slate-500">No upcoming holidays configured.</p>
          ) : (
            holidays.map((h) => (
              <div
                key={h.id}
                className="inline-flex items-center gap-2 rounded-xl border border-[#FFC928]/60 bg-[#FFF8EB] px-3 py-1.5 text-xs"
              >
                <span className="font-mono font-bold text-[#101C3A]">
                  {String(h.holiday_date).slice(0, 10)}
                </span>
                <span className="font-semibold text-slate-700">{h.title}</span>
                {user?.role === 'ADMIN' && (
                  <button
                    type="button"
                    onClick={() => void handleRemoveHoliday(h.id)}
                    className="text-[#DC3545] hover:opacity-75 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

function KpiCard({
  label,
  value,
  sub,
  icon: Icon,
  tone,
}: {
  label: string;
  value: string | number;
  sub?: string;
  icon: React.ComponentType<{ className?: string }>;
  tone: 'navy' | 'green' | 'red' | 'yellow' | 'orange';
}) {
  const styles = {
    navy: 'bg-[#101C3A]/10 text-[#101C3A]',
    green: 'bg-[#16A36A]/15 text-[#16A36A]',
    red: 'bg-[#DC3545]/15 text-[#DC3545]',
    yellow: 'bg-[#FFC928]/25 text-[#B45309]',
    orange: 'bg-[#F47721]/15 text-[#F47721]',
  }[tone];

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">{label}</span>
        <div className={`rounded-lg p-1.5 ${styles}`}>
          <Icon className="h-4 w-4" />
        </div>
      </div>
      <p className="mt-2 text-2xl font-extrabold text-[#101C3A]">{value}</p>
      {sub && <p className="text-[11px] text-slate-500">{sub}</p>}
    </div>
  );
}
