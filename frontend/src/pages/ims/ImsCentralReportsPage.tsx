import { useCallback, useEffect, useMemo, useState } from 'react';
import { Download, Filter, Printer, RotateCcw, Trash2 } from 'lucide-react';
import { apiRequest, getApiBaseUrl } from '../../services/apiClient';
import { useAuth } from '../../context/AuthContext';
import { ErrorBanner, LoadingState } from '../../components/common/StateViews';
import { TzpLogo } from '../../components/common/TzpLogo';
import { usePageMeta } from '../../hooks/usePageMeta';

type ReportCategory = 'student' | 'attendance' | 'fee' | 'exam' | 'analytics';

interface SubTypeOption {
  value: string;
  label: string;
}

const SUBTYPES_BY_CATEGORY: Record<ReportCategory, SubTypeOption[]> = {
  student: [{ value: 'profile', label: 'Student Profile & Admission Report' }],
  attendance: [
    { value: 'daily', label: 'Daily / Session Attendance Log' },
    { value: 'percentage', label: 'Student Attendance Percentage' },
    { value: 'absent', label: 'Absent Student Report' },
  ],
  fee: [
    { value: 'pending', label: 'Pending & Due Fee Report' },
    { value: 'collection', label: 'Fee Collection Report' },
    { value: 'receipts', label: 'Payment Receipts Report' },
  ],
  exam: [
    { value: 'marks', label: 'Examination Marks & Merit List' },
    { value: 'absent', label: 'Absent Student Exam Report' },
  ],
  analytics: [
    { value: 'summary', label: 'Academic Performance Report' },
    { value: 'support', label: 'Students Requiring Academic Support' },
  ],
};

function formatCellValue(key: string, val: unknown): string {
  if (val === null || val === undefined || val === '') return '—';
  if (typeof val === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(val)) {
    return val.slice(0, 10);
  }
  if (key.includes('pct') || key === 'percentage') {
    return `${val}%`;
  }
  if (
    ['gross_fee', 'concession_amount', 'net_payable', 'total_paid', 'remaining_balance', 'amount'].includes(
      key
    )
  ) {
    const n = Number(val);
    return Number.isFinite(n) ? `₹${n.toLocaleString('en-IN')}` : String(val);
  }
  return String(val);
}

function formatHeader(key: string): string {
  return key
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

export function ImsCentralReportsPage() {
  const { user } = useAuth();
  const canViewFinancial = user?.role === 'ADMIN';

  usePageMeta('Reports & Exports — TZP IMS');

  const [category, setCategory] = useState<ReportCategory>('student');
  const [subType, setSubType] = useState<string>('profile');

  // Filter inputs
  const [courseId, setCourseId] = useState('');
  const [batchId, setBatchId] = useState('');
  const [studentId, setStudentId] = useState('');
  const [examId, setExamId] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [paymentStatus, setPaymentStatus] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);

  // Dropdown options
  const [courses, setCourses] = useState<Array<{ id: number; name: string }>>([]);
  const [batches, setBatches] = useState<Array<{ id: number; name: string }>>([]);
  const [students, setStudents] = useState<Array<{ id: number; student_id: string; full_name: string }>>([]);
  const [exams, setExams] = useState<Array<{ id: number; exam_code: string; title: string }>>([]);

  // Report data
  const [rows, setRows] = useState<Array<Record<string, unknown>>>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState('');
  const [cleared, setCleared] = useState(false);

  useEffect(() => {
    Promise.allSettled([
      apiRequest<{ courses?: Array<{ id: number; name: string }> }>('/ims/courses'),
      apiRequest<{ batches?: Array<{ id: number; name: string }> }>('/ims/batches'),
      apiRequest<{ students?: Array<{ id: number; student_id: string; full_name: string }> }>('/ims/students?limit=200'),
      apiRequest<{ exams?: Array<{ id: number; exam_code: string; title: string }> }>('/ims/exams'),
    ]).then(([cRes, bRes, sRes, eRes]) => {
      if (cRes.status === 'fulfilled') setCourses(cRes.value.data.courses ?? []);
      if (bRes.status === 'fulfilled') setBatches(bRes.value.data.batches ?? []);
      if (sRes.status === 'fulfilled') setStudents(sRes.value.data.students ?? []);
      if (eRes.status === 'fulfilled') setExams(eRes.value.data.exams ?? []);
    });
  }, []);

  const buildQueryParams = useCallback(
    (includePagination: boolean) => {
      const qs = new URLSearchParams({ category, subType });
      if (courseId) qs.set('courseId', courseId);
      if (batchId) qs.set('batchId', batchId);
      if (studentId) qs.set('studentId', studentId);
      if (examId) qs.set('examId', examId);
      if (dateFrom) qs.set('dateFrom', dateFrom);
      if (dateTo) qs.set('dateTo', dateTo);
      if (paymentStatus && category === 'fee') qs.set('paymentStatus', paymentStatus);
      if (includePagination) {
        qs.set('page', String(page));
        qs.set('pageSize', String(pageSize));
      }
      return qs.toString();
    },
    [category, subType, courseId, batchId, studentId, examId, dateFrom, dateTo, paymentStatus, page, pageSize]
  );

  const fetchReport = useCallback(async () => {
    setLoading(true);
    setError('');
    setCleared(false);
    try {
      const res = await apiRequest<{
        rows: Array<Record<string, unknown>>;
        total: number;
        page: number;
        pageSize: number;
      }>(`/ims/reports?${buildQueryParams(true)}`);
      setRows(res.data.rows ?? []);
      setTotal(Number(res.data.total ?? 0));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load report.');
      setRows([]);
      setTotal(0);
    } finally {
      setLoading(false);
    }
  }, [buildQueryParams]);

  useEffect(() => {
    fetchReport();
  }, [fetchReport]);

  const handleCategoryChange = (nextCat: ReportCategory) => {
    setCategory(nextCat);
    setSubType(SUBTYPES_BY_CATEGORY[nextCat][0].value);
    setPage(1);
  };

  const handleResetFilters = () => {
    setCourseId('');
    setBatchId('');
    setStudentId('');
    setExamId('');
    setDateFrom('');
    setDateTo('');
    setPaymentStatus('');
    setPage(1);
  };

  const handleClearReport = () => {
    setRows([]);
    setTotal(0);
    setCleared(true);
  };

  const handleExportCsv = async () => {
    setExporting(true);
    setError('');
    try {
      const res = await fetch(`${getApiBaseUrl()}/ims/reports/export/csv?${buildQueryParams(false)}`, {
        credentials: 'include',
      });
      if (!res.ok) {
        throw new Error(`Export failed (${res.status})`);
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `tzp-${category}-${subType}-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'CSV export failed.');
    } finally {
      setExporting(false);
    }
  };

  const columns = useMemo(() => (rows.length > 0 ? Object.keys(rows[0]) : []), [rows]);
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const currentSubTypeLabel =
    SUBTYPES_BY_CATEGORY[category].find((s) => s.value === subType)?.label ?? 'Report';

  const categories: Array<{ id: ReportCategory; label: string }> = [
    { id: 'student', label: 'Student Reports' },
    { id: 'attendance', label: 'Attendance Reports' },
    ...(canViewFinancial ? [{ id: 'fee' as ReportCategory, label: 'Fee Reports' }] : []),
    { id: 'exam', label: 'Examination Reports' },
    { id: 'analytics', label: 'Performance Analytics' },
  ];

  return (
    <div className="space-y-6">
      {/* Official TZP Print Header (visible in Print / PDF output) */}
      <div className="hidden print-only border-b-2 border-[#101C3A] pb-4 mb-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <TzpLogo size="sm" />
            <div>
              <h1 className="text-xl font-bold text-[#101C3A]">
                Tech Zen पाठशाला (TZP)
              </h1>
              <p className="text-xs text-slate-600">
                Institute Management System • Official Report
              </p>
            </div>
          </div>
          <div className="text-right text-xs text-slate-600">
            <p className="font-semibold text-[#101C3A]">{currentSubTypeLabel}</p>
            <p>Generated: {new Date().toLocaleString('en-IN')}</p>
            <p>Total Records: {total}</p>
          </div>
        </div>
      </div>

      {/* Screen Header */}
      <div className="no-print flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Centralized Reports &amp; Exports
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Generate, filter, print (PDF), and export Excel-compatible CSV reports.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={exporting || rows.length === 0}
            className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
          >
            <Download className="h-4 w-4" />
            {exporting ? 'Exporting...' : 'Export CSV'}
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            disabled={rows.length === 0}
            className="inline-flex items-center gap-2 rounded-xl bg-[#101C3A] px-4 py-2 text-sm font-semibold text-white hover:bg-[#192A56] disabled:opacity-50"
          >
            <Printer className="h-4 w-4" />
            Print / Save PDF
          </button>
        </div>
      </div>

      {/* Category Tabs */}
      <div className="no-print flex flex-wrap gap-2">
        {categories.map((cat) => (
          <button
            key={cat.id}
            type="button"
            onClick={() => handleCategoryChange(cat.id)}
            className={`rounded-xl px-4 py-2 text-sm font-semibold transition-colors ${
              category === cat.id
                ? 'bg-[#F4510B] text-white shadow-xs'
                : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-50'
            }`}
          >
            {cat.label}
          </button>
        ))}
      </div>

      {/* Filters Panel */}
      <div className="no-print rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-800">
            <Filter className="h-4 w-4 text-[#F4510B]" />
            Report Configuration &amp; Filters
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleResetFilters}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset
            </button>
            <button
              type="button"
              onClick={handleClearReport}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Clear
            </button>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Report Type</label>
            <select
              value={subType}
              onChange={(e) => {
                setSubType(e.target.value);
                setPage(1);
              }}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white"
            >
              {SUBTYPES_BY_CATEGORY[category].map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Course</label>
            <select
              value={courseId}
              onChange={(e) => {
                setCourseId(e.target.value);
                setPage(1);
              }}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white"
            >
              <option value="">All Courses</option>
              {courses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Batch</label>
            <select
              value={batchId}
              onChange={(e) => {
                setBatchId(e.target.value);
                setPage(1);
              }}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white"
            >
              <option value="">All Batches</option>
              {batches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Student</label>
            <select
              value={studentId}
              onChange={(e) => {
                setStudentId(e.target.value);
                setPage(1);
              }}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white"
            >
              <option value="">All Students</option>
              {students.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.student_id} — {s.full_name}
                </option>
              ))}
            </select>
          </div>

          {(category === 'exam' || category === 'analytics') && (
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Examination</label>
              <select
                value={examId}
                onChange={(e) => {
                  setExamId(e.target.value);
                  setPage(1);
                }}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white"
              >
                <option value="">All Examinations</option>
                {exams.map((ex) => (
                  <option key={ex.id} value={ex.id}>
                    {ex.exam_code} — {ex.title}
                  </option>
                ))}
              </select>
            </div>
          )}

          {category === 'fee' && subType !== 'receipts' && subType !== 'collection' && (
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Payment Status</label>
              <select
                value={paymentStatus}
                onChange={(e) => {
                  setPaymentStatus(e.target.value);
                  setPage(1);
                }}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white"
              >
                <option value="">All Statuses</option>
                <option value="Pending">Pending</option>
                <option value="Partial">Partial</option>
                <option value="Paid">Paid</option>
                <option value="Overdue">Overdue</option>
              </select>
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Date From</label>
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => {
                setDateFrom(e.target.value);
                setPage(1);
              }}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Date To</label>
            <input
              type="date"
              value={dateTo}
              onChange={(e) => {
                setDateTo(e.target.value);
                setPage(1);
              }}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white"
            />
          </div>

          <div className="flex items-end">
            <button
              type="button"
              onClick={() => fetchReport()}
              className="w-full rounded-xl bg-[#F4510B] px-4 py-2 text-sm font-semibold text-white hover:bg-[#d84306]"
            >
              Apply Filters
            </button>
          </div>
        </div>
      </div>

      {error && <ErrorBanner message={error} />}

      {/* Results Table */}
      <div className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
        {loading ? (
          <div className="p-8">
            <LoadingState message="Generating report..." />
          </div>
        ) : cleared ? (
          <div className="p-10 text-center text-sm text-slate-500">
            Report cleared. Adjust filters and click <strong>Apply Filters</strong> to load data.
          </div>
        ) : rows.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">
            No matching records found for the selected filters.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3 font-semibold">#</th>
                  {columns.map((col) => (
                    <th key={col} className="px-4 py-3 font-semibold whitespace-nowrap">
                      {formatHeader(col)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((row, idx) => (
                  <tr key={idx} className="hover:bg-slate-50/70">
                    <td className="px-4 py-2.5 text-xs text-slate-400">
                      {(page - 1) * pageSize + idx + 1}
                    </td>
                    {columns.map((col) => (
                      <td key={col} className="px-4 py-2.5 text-slate-700 whitespace-nowrap">
                        {formatCellValue(col, row[col])}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination Bar */}
        {!loading && rows.length > 0 && (
          <div className="no-print flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 px-4 py-3 bg-slate-50/60 text-xs text-slate-600">
            <div>
              Showing <strong>{(page - 1) * pageSize + 1}</strong>–
              <strong>{Math.min(page * pageSize, total)}</strong> of <strong>{total}</strong> records
            </div>

            <div className="flex items-center gap-2">
              <select
                value={pageSize}
                onChange={(e) => {
                  setPageSize(Number(e.target.value));
                  setPage(1);
                }}
                className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs"
              >
                <option value={25}>25 / page</option>
                <option value={50}>50 / page</option>
                <option value={100}>100 / page</option>
              </select>

              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="rounded-lg border border-slate-200 bg-white px-3 py-1 font-medium hover:bg-slate-100 disabled:opacity-50"
              >
                Prev
              </button>
              <span>
                Page {page} / {totalPages}
              </span>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="rounded-lg border border-slate-200 bg-white px-3 py-1 font-medium hover:bg-slate-100 disabled:opacity-50"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
