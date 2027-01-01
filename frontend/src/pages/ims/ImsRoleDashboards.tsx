import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Award, Bell, BookOpen, CalendarDays, ClipboardCheck, FileSpreadsheet, GraduationCap, Receipt, ShieldCheck, User, Users, Wallet } from 'lucide-react';
import { apiRequest } from '../../services/apiClient';
import { ErrorBanner, LoadingState } from '../../components/common/StateViews';
import { FeeReceiptModal, ReceiptViewData } from '../../components/ims/FeeReceiptModal';
import { ReportCardModal, ReportCardSubject, ReportCardSummary } from '../../components/ims/ReportCardModal';
import { StudentAnalyticsPayload, StudentPerformanceView } from '../../components/ims/StudentPerformanceView';
import { usePageMeta } from '../../hooks/usePageMeta';
import type { ImsUser } from '../../types';

interface AnnouncementItem {
  id: number;
  title: string;
  message: string | null;
  created_at: string;
}

interface PublishedResultBundle {
  results: Array<ReportCardSummary & { subjects: ReportCardSubject[] }>;
  template: Record<string, unknown> | null;
  institute: Record<string, string> | null;
}

function PublishedResultsCard({
  title,
  bundle,
}: {
  title: string;
  bundle: PublishedResultBundle;
}) {
  const [selected, setSelected] = useState<(ReportCardSummary & { subjects: ReportCardSubject[] }) | null>(null);

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-3">
      <h2 className="text-base font-extrabold text-[#101C3A] flex items-center gap-2">
        <Award className="h-4 w-4 text-[#F47721]" />
        {title}
      </h2>
      {bundle.results.length === 0 ? (
        <p className="text-xs text-slate-500">No published report cards yet.</p>
      ) : (
        <div className="space-y-2 text-xs">
          {bundle.results.map((r) => (
            <div key={r.exam_id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 p-3">
              <div>
                <p className="font-bold text-[#101C3A]">{r.exam_title}</p>
                <p className="text-[11px] text-slate-500">
                  Score: <span className="font-bold text-[#101C3A]">{r.total_obtained}/{r.total_max}</span> ({r.percentage}%) • Grade: {r.grade} • {r.result_status}
                  {r.batch_rank ? ` • Rank #${r.batch_rank}` : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelected(r)}
                className="inline-flex items-center gap-1 rounded-lg bg-[#101C3A] px-3 py-1.5 font-bold text-[#FFC928] cursor-pointer"
              >
                <Award className="h-3.5 w-3.5" />
                Report Card
              </button>
            </div>
          ))}
        </div>
      )}
      {selected && (
        <ReportCardModal
          summary={selected}
          subjects={selected.subjects}
          institute={bundle.institute}
          template={bundle.template}
          onClose={() => setSelected(null)}
        />
      )}
    </div>
  );
}

interface ExamItem {
  id: number;
  exam_code: string;
  title: string;
  category: string;
  test_mode: 'Online' | 'Offline';
  start_date: string;
  total_marks: string;
  status: string;
  results_published: number;
  attempt_status: string | null;
  total_score: string | null;
}

function ExamsCard({
  title,
  exams,
  canStart,
}: {
  title: string;
  exams: ExamItem[];
  canStart: boolean;
}) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-3">
      <h2 className="text-base font-extrabold text-[#101C3A] flex items-center gap-2">
        <FileSpreadsheet className="h-4 w-4 text-[#F47721]" />
        {title}
      </h2>
      {exams.length === 0 ? (
        <p className="text-xs text-slate-500">No examinations scheduled yet.</p>
      ) : (
        <div className="space-y-2 text-xs">
          {exams.map((ex) => (
            <div key={ex.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 p-3">
              <div>
                <p className="font-bold text-[#101C3A]">
                  {ex.title}{' '}
                  <span className="font-mono text-[10px] text-slate-500">({ex.exam_code})</span>
                </p>
                <p className="text-[11px] text-slate-500">
                  {ex.test_mode} • {String(ex.start_date).slice(0, 10)} • {ex.total_marks} marks
                  {ex.results_published === 1 && ex.total_score !== null
                    ? ` • Score: ${ex.total_score}/${ex.total_marks}`
                    : ''}
                </p>
              </div>
              {canStart && ex.test_mode === 'Online' && (!ex.attempt_status || ex.attempt_status === 'InProgress') ? (
                <Link
                  to={`/ims/student/exam/${ex.id}`}
                  className="rounded-lg bg-[#F47721] px-3 py-1.5 font-extrabold text-white"
                >
                  {ex.attempt_status === 'InProgress' ? 'Resume Test' : 'Start Test'}
                </Link>
              ) : (
                <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[10px] font-bold text-[#101C3A]">
                  {ex.attempt_status || ex.status}
                </span>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

interface FeeBundlePayload {
  accounts: Array<{
    id: number;
    course_name: string;
    batch_name: string;
    net_payable: string;
    total_paid: string;
    remaining_balance: string;
    status: string;
  }>;
  installments: Array<{
    id: number;
    course_name: string;
    title: string;
    due_date: string;
    amount_due: string;
    amount_paid: string;
    status: string;
  }>;
  receipts: ReceiptViewData[];
  institute: Record<string, string> | null;
}

function FeeViewCard({
  title,
  bundle,
}: {
  title: string;
  bundle: FeeBundlePayload;
}) {
  const [activeReceipt, setActiveReceipt] = useState<ReceiptViewData | null>(null);

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
      <h2 className="text-base font-extrabold text-[#101C3A] flex items-center gap-2">
        <Wallet className="h-4 w-4 text-[#F47721]" />
        {title}
      </h2>

      {bundle.accounts.length === 0 ? (
        <p className="text-xs text-slate-500">No fee accounts recorded yet.</p>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
          {bundle.accounts.map((a) => (
            <div key={a.id} className="rounded-xl border border-slate-200 p-3.5 space-y-1">
              <div className="flex justify-between">
                <span className="font-extrabold text-[#101C3A]">{a.course_name}</span>
                <span className="rounded-full bg-[#101C3A]/10 px-2 py-0.5 text-[10px] font-bold">
                  {a.status}
                </span>
              </div>
              <p className="text-slate-500">{a.batch_name}</p>
              <div className="pt-2 flex justify-between font-bold">
                <span>Net: ₹{Number(a.net_payable).toLocaleString('en-IN')}</span>
                <span className="text-[#16A36A]">Paid: ₹{Number(a.total_paid).toLocaleString('en-IN')}</span>
                <span className="text-[#F47721]">Due: ₹{Number(a.remaining_balance).toLocaleString('en-IN')}</span>
              </div>
            </div>
          ))}
        </div>
      )}

      {bundle.receipts.length > 0 && (
        <div className="space-y-2 text-xs">
          <h3 className="font-extrabold text-[#101C3A]">Payment Receipts</h3>
          {bundle.receipts.map((r) => (
            <div key={r.receipt_number} className="flex items-center justify-between rounded-xl border border-slate-200 px-3 py-2">
              <div>
                <p className="font-mono font-bold text-[#101C3A]">{r.receipt_number}</p>
                <p className="text-[11px] text-slate-500">
                  ₹{Number(r.amount_received).toLocaleString('en-IN')} • {String(r.payment_date).slice(0, 10)} • {r.status}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveReceipt(r)}
                className="inline-flex items-center gap-1 rounded-lg bg-[#101C3A] px-2.5 py-1 font-bold text-[#FFC928] cursor-pointer"
              >
                <Receipt className="h-3.5 w-3.5" />
                View / PDF
              </button>
            </div>
          ))}
        </div>
      )}

      {activeReceipt && (
        <FeeReceiptModal
          receipt={activeReceipt}
          institute={bundle.institute}
          onClose={() => setActiveReceipt(null)}
        />
      )}
    </div>
  );
}

interface TimetableSlotItem {
  id: number;
  day_of_week: string;
  start_time: string;
  end_time: string;
  is_break: number;
  batch_name: string;
  course_name: string;
  subject_name: string | null;
  teacher_name: string | null;
  room_or_label: string | null;
}

function getTodayShortDay(): string {
  const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  return days[new Date().getDay()] || 'Mon';
}

function TimetableSummaryCard({
  title,
  entries,
}: {
  title: string;
  entries: TimetableSlotItem[];
}) {
  const today = getTodayShortDay();
  const todaysClasses = entries.filter((e) => e.day_of_week === today);

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-base font-extrabold text-[#101C3A] flex items-center gap-2">
          <CalendarDays className="h-4 w-4 text-[#F47721]" />
          {title}
        </h2>
        <span className="rounded-full bg-[#101C3A] px-2.5 py-0.5 text-[10px] font-bold text-[#FFC928]">
          Today ({today}): {todaysClasses.length} slot(s)
        </span>
      </div>

      {entries.length === 0 ? (
        <p className="text-xs text-slate-500">No published timetable slots yet.</p>
      ) : (
        <div className="overflow-x-auto max-h-60">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 text-slate-500 uppercase">
              <tr>
                <th className="py-2">Day</th>
                <th className="py-2">Time</th>
                <th className="py-2">Subject / Course</th>
                <th className="py-2">Batch</th>
                <th className="py-2">Teacher</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {entries.map((slot) => (
                <tr key={slot.id} className={slot.day_of_week === today ? 'bg-[#FFF8EB]' : ''}>
                  <td className="py-2 font-bold text-[#101C3A]">{slot.day_of_week}</td>
                  <td className="py-2 font-mono text-[#F47721] font-bold">
                    {slot.start_time.slice(0, 5)}–{slot.end_time.slice(0, 5)}
                  </td>
                  <td className="py-2 font-semibold">
                    {slot.is_break === 1 ? slot.room_or_label || 'Break' : slot.subject_name || slot.course_name}
                  </td>
                  <td className="py-2 text-slate-600">{slot.batch_name}</td>
                  <td className="py-2 text-slate-600">{slot.teacher_name || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

interface AttendanceSummaryPayload {
  month: string;
  summary: {
    totalSessions: number;
    present: number;
    late: number;
    absent: number;
    leave: number;
    attendancePercentage: number;
  };
  absentDates: string[];
  history: Array<{
    id: number;
    attendance_date: string;
    status: string;
    batch_name: string;
    course_name: string;
    period_number: number;
  }>;
}

export function ImsTeacherDashboardPage() {
  const [data, setData] = useState<{
    user: ImsUser;
    permissions: string[];
    assignedBatches: Array<{
      id: number;
      batch_code: string;
      name: string;
      course_name: string;
      timing_label: string;
      days_of_week: string;
      status: string;
      student_count: number;
    }>;
    announcements: AnnouncementItem[];
  } | null>(null);
  const [timetable, setTimetable] = useState<TimetableSlotItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  usePageMeta('Teacher Dashboard — TZP IMS');

  useEffect(() => {
    Promise.all([
      apiRequest<NonNullable<typeof data>>('/ims/portal/teacher/overview'),
      apiRequest<{ entries: TimetableSlotItem[] }>('/ims/portal/teacher/timetable'),
    ])
      .then(([ov, tt]) => {
        setData(ov.data);
        setTimetable(tt.data.entries);
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load teacher portal'))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <LoadingState message="Loading Teacher Workspace..." />;
  if (error) return <ErrorBanner message={error} />;
  if (!data) return null;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-extrabold text-[#101C3A]">Teacher Dashboard</h1>
          <p className="text-sm text-slate-600">Tech Zen पाठशाला — Faculty Workspace</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            to="/ims/teacher/attendance/mark"
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#F47721] px-4 py-2 text-xs font-extrabold text-white shadow-sm"
          >
            <ClipboardCheck className="h-4 w-4" />
            Mark Attendance
          </Link>
          <Link
            to="/ims/teacher/attendance/reports"
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#101C3A] px-4 py-2 text-xs font-extrabold text-[#FFC928]"
          >
            <FileSpreadsheet className="h-4 w-4" />
            Attendance Reports
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center gap-3 mb-3">
            <div className="rounded-xl bg-[#F47721]/10 p-2.5 text-[#F47721]">
              <User className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-[#101C3A]">{data.user.fullName}</h2>
              <p className="text-xs text-slate-500">@{data.user.username} • {data.user.role}</p>
            </div>
          </div>
          <p className="text-xs text-slate-600">
            Assigned Batches: <span className="font-bold text-[#101C3A]">{data.assignedBatches.length}</span>
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center gap-2 mb-2">
            <ShieldCheck className="h-5 w-5 text-[#16A36A]" />
            <h2 className="text-base font-extrabold text-[#101C3A]">Active Permissions</h2>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {data.permissions.map((p) => (
              <span key={p} className="rounded-lg bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-semibold text-[#101C3A]">
                {p}
              </span>
            ))}
          </div>
        </div>
      </div>

      {/* Assigned Batches */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <h2 className="text-base font-extrabold text-[#101C3A] flex items-center gap-2 mb-3">
          <Users className="h-4 w-4 text-[#F47721]" />
          My Assigned Batches
        </h2>
        {data.assignedBatches.length === 0 ? (
          <p className="text-sm text-slate-500">No batches assigned yet.</p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {data.assignedBatches.map((b) => (
              <div key={b.id} className="rounded-xl border border-slate-200 p-4">
                <div className="flex justify-between items-center">
                  <span className="font-mono text-xs font-bold text-[#F47721]">{b.batch_code}</span>
                  <span className="rounded-full bg-[#16A36A]/15 px-2 py-0.5 text-[10px] font-bold text-[#16A36A]">
                    {b.student_count} Students
                  </span>
                </div>
                <p className="mt-1 font-extrabold text-[#101C3A]">{b.name}</p>
                <p className="text-xs text-slate-600">{b.course_name} • {b.timing_label}</p>
              </div>
            ))}
          </div>
        )}
      </div>

      <TimetableSummaryCard title="My Teaching Timetable" entries={timetable} />

      <AnnouncementsBox announcements={data.announcements} />
    </div>
  );
}

export function ImsStudentDashboardPage() {
  const [month, setMonth] = useState(new Date().toISOString().slice(0, 7));
  const [sectionTab, setSectionTab] = useState<'all' | 'attendance' | 'timetable' | 'exams' | 'analytics' | 'fees'>('all');
  const [data, setData] = useState<{
    user: ImsUser;
    studentProfile: {
      student_id: string;
      full_name: string;
      mobile: string;
      father_guardian_name: string;
      admission_date: string;
      status: string;
    } | null;
    enrolments: Array<{
      id: number;
      course_name: string;
      batch_name: string;
      timing_label: string;
      days_of_week: string;
      status: string;
    }>;
    announcements: AnnouncementItem[];
  } | null>(null);
  const [attendance, setAttendance] = useState<AttendanceSummaryPayload | null>(null);
  const [timetable, setTimetable] = useState<TimetableSlotItem[]>([]);
  const [fees, setFees] = useState<FeeBundlePayload | null>(null);
  const [exams, setExams] = useState<ExamItem[]>([]);
  const [publishedResults, setPublishedResults] = useState<PublishedResultBundle | null>(null);
  const [analytics, setAnalytics] = useState<StudentAnalyticsPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  usePageMeta('Student Dashboard — TZP IMS');

  useEffect(() => {
    Promise.all([
      apiRequest<NonNullable<typeof data>>('/ims/portal/student/overview'),
      apiRequest<{ entries: TimetableSlotItem[] }>('/ims/portal/student/timetable'),
      apiRequest<FeeBundlePayload>('/ims/portal/student/fees'),
      apiRequest<{ exams: ExamItem[] }>('/ims/portal/student/exams'),
      apiRequest<PublishedResultBundle>('/ims/portal/student/results'),
      apiRequest<StudentAnalyticsPayload>('/ims/portal/student/analytics'),
    ])
      .then(([ov, tt, fe, ex, pr, an]) => {
        setData(ov.data);
        setTimetable(tt.data.entries);
        setFees(fe.data);
        setExams(ex.data.exams);
        setPublishedResults(pr.data);
        setAnalytics(an.data);
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load student portal'))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    apiRequest<AttendanceSummaryPayload>(`/ims/portal/student/attendance?month=${month}`)
      .then((res) => setAttendance(res.data))
      .catch(() => {});
  }, [month]);

  if (loading) return <LoadingState message="Loading Student Portal..." />;
  if (error) return <ErrorBanner message={error} />;
  if (!data) return null;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-[#101C3A]">Student Dashboard</h1>
        <p className="text-sm text-slate-600">Tech Zen पाठशाला — Student Learning Portal</p>
      </div>

      <div className="flex flex-wrap gap-2">
        {(
          [
            { id: 'all', label: 'All Sections' },
            { id: 'attendance', label: 'Attendance' },
            { id: 'timetable', label: 'Timetable' },
            { id: 'exams', label: 'Tests & Report Cards' },
            { id: 'analytics', label: 'Performance' },
            { id: 'fees', label: 'Fees & Receipts' },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setSectionTab(tab.id)}
            className={`rounded-xl px-3.5 py-1.5 text-xs font-extrabold transition-colors cursor-pointer ${
              sectionTab === tab.id
                ? 'bg-[#F47721] text-white shadow-xs'
                : 'bg-white border border-slate-200 text-[#101C3A] hover:border-[#F47721]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <h2 className="text-base font-extrabold text-[#101C3A] mb-3 flex items-center gap-2">
          <User className="h-4 w-4 text-[#F47721]" />
          Personal Profile
        </h2>
        {data.studentProfile ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <p><span className="font-bold">Student ID:</span> <span className="font-mono text-[#F47721] font-bold">{data.studentProfile.student_id}</span></p>
            <p><span className="font-bold">Full Name:</span> {data.studentProfile.full_name}</p>
            <p><span className="font-bold">Mobile:</span> {data.studentProfile.mobile}</p>
            <p><span className="font-bold">Guardian:</span> {data.studentProfile.father_guardian_name}</p>
          </div>
        ) : (
          <p className="text-xs text-slate-500">Logged in as {data.user.fullName} (@{data.user.username}).</p>
        )}
      </div>

      {(sectionTab === 'all' || sectionTab === 'attendance') && attendance && (
        <AttendanceViewCard
          title="My Attendance"
          month={month}
          onMonthChange={setMonth}
          attendance={attendance}
        />
      )}

      {(sectionTab === 'all' || sectionTab === 'timetable') && (
        <TimetableSummaryCard title="My Class Timetable" entries={timetable} />
      )}

      {(sectionTab === 'all' || sectionTab === 'exams') && (
        <>
          <ExamsCard title="My Tests & Results" exams={exams} canStart />
          {publishedResults && (
            <PublishedResultsCard title="Published Report Cards" bundle={publishedResults} />
          )}
        </>
      )}

      {(sectionTab === 'all' || sectionTab === 'analytics') && analytics && (
        <StudentPerformanceView title="My Performance Analytics" data={analytics} />
      )}

      {(sectionTab === 'all' || sectionTab === 'fees') && fees && (
        <FeeViewCard title="My Fees & Payment Receipts" bundle={fees} />
      )}

      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <h2 className="text-base font-extrabold text-[#101C3A] mb-3 flex items-center gap-2">
          <BookOpen className="h-4 w-4 text-[#F47721]" />
          Enrolled Courses &amp; Batches
        </h2>
        {data.enrolments.length === 0 ? (
          <p className="text-xs text-slate-500">No active course enrolments yet.</p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {data.enrolments.map((e) => (
              <div key={e.id} className="rounded-xl border border-slate-200 p-4">
                <p className="font-extrabold text-[#101C3A]">{e.course_name}</p>
                <p className="text-xs font-semibold text-[#F47721]">{e.batch_name}</p>
                <p className="text-xs text-slate-500 mt-1">{e.timing_label} • {e.days_of_week}</p>
              </div>
            ))}
          </div>
        )}
      </div>

      <AnnouncementsBox announcements={data.announcements} />
    </div>
  );
}

export function ImsParentDashboardPage() {
  const [month, setMonth] = useState(new Date().toISOString().slice(0, 7));
  const [sectionTab, setSectionTab] = useState<'all' | 'attendance' | 'timetable' | 'exams' | 'analytics' | 'fees'>('all');
  const [overview, setOverview] = useState<{
    user: ImsUser;
    linkedChildren: Array<{
      student_db_id: number;
      student_id: string;
      full_name: string;
      relationship: string;
      status: string;
    }>;
    announcements: AnnouncementItem[];
  } | null>(null);
  const [selectedChildId, setSelectedChildId] = useState<number | null>(null);
  const [childDetail, setChildDetail] = useState<{
    student: {
      student_id: string;
      full_name: string;
      mobile: string;
      father_guardian_name: string;
      admission_date: string;
      status: string;
      address: string;
    };
    enrolments: Array<{
      id: number;
      course_name: string;
      batch_name: string;
      timing_label: string;
      days_of_week: string;
      status: string;
    }>;
  } | null>(null);
  const [childAttendance, setChildAttendance] = useState<AttendanceSummaryPayload | null>(null);
  const [childTimetable, setChildTimetable] = useState<TimetableSlotItem[]>([]);
  const [childFees, setChildFees] = useState<FeeBundlePayload | null>(null);
  const [childExams, setChildExams] = useState<ExamItem[]>([]);
  const [childResults, setChildResults] = useState<PublishedResultBundle | null>(null);
  const [childAnalytics, setChildAnalytics] = useState<StudentAnalyticsPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [childLoading, setChildLoading] = useState(false);
  const [error, setError] = useState('');

  usePageMeta('Parent Dashboard — TZP IMS');

  useEffect(() => {
    apiRequest<NonNullable<typeof overview>>('/ims/portal/parent/overview')
      .then((res) => {
        setOverview(res.data);
        if (res.data.linkedChildren.length > 0) {
          setSelectedChildId(res.data.linkedChildren[0].student_db_id);
        }
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load parent portal'))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    if (!selectedChildId) {
      setChildDetail(null);
      setChildAttendance(null);
      return;
    }
    setChildLoading(true);
    Promise.all([
      apiRequest<NonNullable<typeof childDetail>>(`/ims/portal/parent/children/${selectedChildId}`),
      apiRequest<AttendanceSummaryPayload>(
        `/ims/portal/parent/children/${selectedChildId}/attendance?month=${month}`
      ),
      apiRequest<{ entries: TimetableSlotItem[] }>(
        `/ims/portal/parent/children/${selectedChildId}/timetable`
      ),
      apiRequest<FeeBundlePayload>(`/ims/portal/parent/children/${selectedChildId}/fees`),
      apiRequest<{ exams: ExamItem[] }>(`/ims/portal/parent/children/${selectedChildId}/exams`),
      apiRequest<PublishedResultBundle>(`/ims/portal/parent/children/${selectedChildId}/results`),
      apiRequest<StudentAnalyticsPayload>(`/ims/portal/parent/children/${selectedChildId}/analytics`),
    ])
      .then(([dRes, aRes, tRes, fRes, eRes, rRes, anRes]) => {
        setChildDetail(dRes.data);
        setChildAttendance(aRes.data);
        setChildTimetable(tRes.data.entries);
        setChildFees(fRes.data);
        setChildExams(eRes.data.exams);
        setChildResults(rRes.data);
        setChildAnalytics(anRes.data);
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load child record'))
      .finally(() => setChildLoading(false));
  }, [selectedChildId, month]);

  if (loading) return <LoadingState message="Loading Parent Portal..." />;
  if (error) return <ErrorBanner message={error} />;
  if (!overview) return null;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-extrabold text-[#101C3A]">Parent Dashboard</h1>
          <p className="text-sm text-slate-600">
            View-Only Monitoring Portal • Switch between linked children below
          </p>
        </div>

        {overview.linkedChildren.length > 0 && (
          <div className="flex items-center gap-2">
            <label htmlFor="child-switcher" className="text-xs font-extrabold text-[#101C3A]">
              Selected Child:
            </label>
            <select
              id="child-switcher"
              value={selectedChildId ?? ''}
              onChange={(e) => setSelectedChildId(Number(e.target.value))}
              className="rounded-xl border border-[#F47721] bg-white px-3.5 py-2 text-xs font-extrabold text-[#101C3A] shadow-xs"
            >
              {overview.linkedChildren.map((c) => (
                <option key={c.student_db_id} value={c.student_db_id}>
                  {c.full_name} ({c.student_id})
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {overview.announcements.length > 0 && (
        <div className="rounded-2xl border border-[#FFC928] bg-[#FFF8EB] p-4 space-y-2 shadow-xs">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-extrabold text-[#101C3A] flex items-center gap-2">
              <Bell className="h-4 w-4 text-[#F4510B]" />
              Parent Notices &amp; Announcements
            </h2>
            <span className="rounded-full bg-[#F4510B] px-2 py-0.5 text-[10px] font-extrabold text-white">
              {overview.announcements.length} Active
            </span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
            {overview.announcements.map((a) => (
              <div key={a.id} className="rounded-xl bg-white border border-[#FFC928]/60 px-3 py-2 text-xs">
                <p className="font-extrabold text-[#101C3A]">{a.title}</p>
                {a.message && <p className="text-slate-600 mt-0.5">{a.message}</p>}
              </div>
            ))}
          </div>
        </div>
      )}

      {overview.linkedChildren.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-6 text-sm text-slate-500">
          No children are currently linked to your parent account. Please contact the Institute Admin.
        </div>
      ) : (
        <>
          <div className="flex flex-wrap gap-2">
            {overview.linkedChildren.map((c) => (
              <button
                key={c.student_db_id}
                type="button"
                onClick={() => setSelectedChildId(c.student_db_id)}
                className={`rounded-xl px-4 py-2 text-xs font-extrabold transition-colors cursor-pointer ${
                  selectedChildId === c.student_db_id
                    ? 'bg-[#101C3A] text-[#FFC928] shadow-sm'
                    : 'bg-white border border-slate-200 text-[#101C3A] hover:border-[#F47721]'
                }`}
              >
                {c.full_name} • {c.student_id}
              </button>
            ))}
          </div>

          {childLoading ? (
            <LoadingState message="Loading child records..." />
          ) : (
            childDetail && (
              <div className="space-y-4">
                {/* Highlighted Latest Exam Results Banner */}
                {childResults && childResults.results.length > 0 && (
                  <div className="rounded-2xl border-2 border-[#16A36A]/40 bg-gradient-to-r from-[#ECFDF5] to-white p-4 shadow-xs">
                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-3">
                      <div>
                        <span className="inline-block rounded-full bg-[#16A36A] px-2.5 py-0.5 text-[10px] font-extrabold uppercase text-white">
                          Latest Published Result
                        </span>
                        <h2 className="text-base font-extrabold text-[#101C3A] mt-1">
                          {childResults.results[0].exam_title} ({childResults.results[0].exam_code})
                        </h2>
                      </div>
                      <button
                        type="button"
                        onClick={() => setSectionTab('exams')}
                        className="rounded-xl bg-[#101C3A] px-4 py-2 text-xs font-extrabold text-[#FFC928] cursor-pointer w-fit"
                      >
                        View Full Report Card
                      </button>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                      <div className="rounded-xl bg-white border border-slate-200 p-2.5">
                        <p className="text-slate-500">Marks</p>
                        <p className="font-extrabold text-[#101C3A]">
                          {childResults.results[0].total_obtained} / {childResults.results[0].total_max}
                        </p>
                      </div>
                      <div className="rounded-xl bg-white border border-slate-200 p-2.5">
                        <p className="text-slate-500">Percentage</p>
                        <p className="font-extrabold text-[#F47721]">{childResults.results[0].percentage}%</p>
                      </div>
                      <div className="rounded-xl bg-white border border-slate-200 p-2.5">
                        <p className="text-slate-500">Grade</p>
                        <p className="font-extrabold text-[#101C3A]">
                          {childResults.results[0].grade} ({childResults.results[0].division})
                        </p>
                      </div>
                      <div className="rounded-xl bg-white border border-slate-200 p-2.5">
                        <p className="text-slate-500">Result &amp; Rank</p>
                        <p className={`font-extrabold ${childResults.results[0].result_status === 'Pass' ? 'text-[#16A36A]' : 'text-[#DC3545]'}`}>
                          {childResults.results[0].result_status}
                          {childResults.results[0].batch_rank ? ` • #${childResults.results[0].batch_rank}` : ''}
                        </p>
                      </div>
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-2 text-xs">
                    <h2 className="text-base font-extrabold text-[#101C3A] flex items-center gap-2 mb-2">
                      <GraduationCap className="h-4 w-4 text-[#F47721]" />
                      Student Profile
                    </h2>
                    <p><span className="font-bold">Student ID:</span> <span className="font-mono font-bold text-[#F47721]">{childDetail.student.student_id}</span></p>
                    <p><span className="font-bold">Name:</span> {childDetail.student.full_name}</p>
                    <p><span className="font-bold">Admission Date:</span> {String(childDetail.student.admission_date).slice(0, 10)}</p>
                    <p><span className="font-bold">Status:</span> {childDetail.student.status}</p>
                  </div>

                  <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                    <h2 className="text-base font-extrabold text-[#101C3A] mb-3">
                      Enrolled Courses &amp; Batches
                    </h2>
                    {childDetail.enrolments.length === 0 ? (
                      <p className="text-xs text-slate-500">No active enrolments.</p>
                    ) : (
                      <div className="space-y-2">
                        {childDetail.enrolments.map((e) => (
                          <div key={e.id} className="rounded-xl border border-slate-200 p-3 text-xs">
                            <p className="font-bold text-[#101C3A]">{e.course_name} — {e.batch_name}</p>
                            <p className="text-slate-500">{e.timing_label} • {e.days_of_week}</p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap gap-2">
                  {(
                    [
                      { id: 'all', label: 'All Sections' },
                      { id: 'attendance', label: 'Attendance' },
                      { id: 'timetable', label: 'Timetable' },
                      { id: 'fees', label: 'Fees & Receipts' },
                      { id: 'exams', label: 'Exams & Report Cards' },
                      { id: 'analytics', label: 'Performance' },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setSectionTab(tab.id)}
                      className={`rounded-xl px-3.5 py-1.5 text-xs font-extrabold transition-colors cursor-pointer ${
                        sectionTab === tab.id
                          ? 'bg-[#F47721] text-white shadow-xs'
                          : 'bg-white border border-slate-200 text-[#101C3A] hover:border-[#F47721]'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                {(sectionTab === 'all' || sectionTab === 'attendance') && childAttendance && (
                  <AttendanceViewCard
                    title={`Attendance — ${childDetail.student.full_name}`}
                    month={month}
                    onMonthChange={setMonth}
                    attendance={childAttendance}
                  />
                )}

                {(sectionTab === 'all' || sectionTab === 'timetable') && (
                  <TimetableSummaryCard
                    title={`Timetable — ${childDetail.student.full_name}`}
                    entries={childTimetable}
                  />
                )}

                {(sectionTab === 'all' || sectionTab === 'fees') && childFees && (
                  <FeeViewCard
                    title={`Fees & Receipts — ${childDetail.student.full_name}`}
                    bundle={childFees}
                  />
                )}

                {(sectionTab === 'all' || sectionTab === 'exams') && (
                  <>
                    <ExamsCard
                      title={`Tests & Released Results — ${childDetail.student.full_name}`}
                      exams={childExams}
                      canStart={false}
                    />
                    {childResults && (
                      <PublishedResultsCard
                        title={`Report Cards — ${childDetail.student.full_name}`}
                        bundle={childResults}
                      />
                    )}
                  </>
                )}

                {(sectionTab === 'all' || sectionTab === 'analytics') && childAnalytics && (
                  <StudentPerformanceView
                    title={`Academic Performance — ${childDetail.student.full_name}`}
                    data={childAnalytics}
                  />
                )}
              </div>
            )
          )}
        </>
      )}
    </div>
  );
}

function AttendanceViewCard({
  title,
  month,
  onMonthChange,
  attendance,
}: {
  title: string;
  month: string;
  onMonthChange: (m: string) => void;
  attendance: AttendanceSummaryPayload;
}) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <h2 className="text-base font-extrabold text-[#101C3A] flex items-center gap-2">
          <CalendarDays className="h-4 w-4 text-[#F47721]" />
          {title}
        </h2>
        <input
          type="month"
          value={month}
          onChange={(e) => onMonthChange(e.target.value)}
          className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-bold"
        />
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-xs">
        <div className="rounded-xl bg-[#F47721]/10 p-3">
          <p className="text-slate-500 font-bold">Attendance %</p>
          <p className="text-xl font-extrabold text-[#F47721]">{attendance.summary.attendancePercentage}%</p>
        </div>
        <div className="rounded-xl bg-[#16A36A]/10 p-3">
          <p className="text-slate-500 font-bold">Present</p>
          <p className="text-xl font-extrabold text-[#16A36A]">{attendance.summary.present}</p>
        </div>
        <div className="rounded-xl bg-[#FFC928]/20 p-3">
          <p className="text-slate-500 font-bold">Late</p>
          <p className="text-xl font-extrabold text-[#B45309]">{attendance.summary.late}</p>
        </div>
        <div className="rounded-xl bg-[#DC3545]/10 p-3">
          <p className="text-slate-500 font-bold">Absent</p>
          <p className="text-xl font-extrabold text-[#DC3545]">{attendance.summary.absent}</p>
        </div>
        <div className="rounded-xl bg-slate-100 p-3">
          <p className="text-slate-500 font-bold">Leave</p>
          <p className="text-xl font-extrabold text-[#101C3A]">{attendance.summary.leave}</p>
        </div>
      </div>

      {attendance.absentDates.length > 0 && (
        <div className="rounded-xl bg-red-50 border border-red-200 p-3 text-xs">
          <span className="font-bold text-[#DC3545]">Absent Dates: </span>
          <span className="text-slate-700">{attendance.absentDates.join(', ')}</span>
        </div>
      )}

      {attendance.history.length > 0 && (
        <div className="overflow-x-auto max-h-56">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 text-slate-500 uppercase">
              <tr>
                <th className="py-2">Date</th>
                <th className="py-2">Course / Batch</th>
                <th className="py-2">Period</th>
                <th className="py-2">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {attendance.history.map((h) => (
                <tr key={h.id}>
                  <td className="py-2 font-mono">{String(h.attendance_date).slice(0, 10)}</td>
                  <td className="py-2">{h.course_name} — {h.batch_name}</td>
                  <td className="py-2">P{h.period_number}</td>
                  <td className="py-2 font-bold">{h.status}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function AnnouncementsBox({ announcements }: { announcements: AnnouncementItem[] }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
      <h2 className="text-base font-extrabold text-[#101C3A] flex items-center gap-2 mb-3">
        <Bell className="h-4 w-4 text-[#F47721]" />
        Institute Announcements
      </h2>
      {announcements.length === 0 ? (
        <p className="text-sm text-slate-500">No active announcements.</p>
      ) : (
        <div className="space-y-2.5">
          {announcements.map((a) => (
            <div key={a.id} className="rounded-xl bg-[#FFF8EB] border border-[#FFC928]/40 p-3.5">
              <p className="font-bold text-sm text-[#101C3A]">{a.title}</p>
              {a.message && <p className="mt-1 text-xs text-slate-700">{a.message}</p>}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
