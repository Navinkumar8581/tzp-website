import { useCallback, useEffect, useState } from 'react';
import { Download, Printer } from 'lucide-react';
import { apiRequest } from '../../services/apiClient';
import { ErrorBanner, LoadingState } from '../../components/common/StateViews';
import { usePageMeta } from '../../hooks/usePageMeta';

const REPORT_TYPES = [
  ['daily', 'Daily Collection'],
  ['monthly', 'Monthly Collection'],
  ['student', 'Student-wise Fee Report'],
  ['pending', 'Pending Fee Report'],
  ['overdue', 'Overdue Installments'],
  ['course', 'Course & Batch Summary'],
  ['concession', 'Concession & Scholarship'],
  ['refund', 'Refund Report'],
  ['method', 'Payment Method Summary'],
] as const;

export function ImsFeeReportsPage() {
  const [type, setType] = useState<string>('daily');
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [month, setMonth] = useState(new Date().toISOString().slice(0, 7));
  const [rows, setRows] = useState<Array<Record<string, unknown>>>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  usePageMeta('Fee Reports — TZP IMS');

  const queryStr = new URLSearchParams({ type, date, month }).toString();

  const loadReport = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiRequest<{ rows: Array<Record<string, unknown>> }>(
        `/ims/fees/reports?${queryStr}`
      );
      setRows(res.data.rows);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load fee report');
    } finally {
      setLoading(false);
    }
  }, [queryStr]);

  useEffect(() => {
    void loadReport();
  }, [loadReport]);

  const columns = rows.length > 0 ? Object.keys(rows[0]) : [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between print:hidden">
        <div>
          <h1 className="text-2xl font-extrabold text-[#101C3A]">Financial &amp; Fee Reports</h1>
          <p className="text-sm text-slate-600">
            Collection, pending, overdue, concession, refund, and payment method reports.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <a
            href={`/api/v1/ims/fees/export/excel?${queryStr}`}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#16A36A] px-4 py-2 text-xs font-extrabold text-white"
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

      <div className="flex flex-wrap gap-3 rounded-2xl border border-slate-200 bg-white p-4 print:hidden">
        <select
          value={type}
          onChange={(e) => setType(e.target.value)}
          className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold"
        >
          {REPORT_TYPES.map(([val, label]) => (
            <option key={val} value={val}>
              {label}
            </option>
          ))}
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
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
        {loading ? (
          <div className="p-8">
            <LoadingState message="Loading financial report..." />
          </div>
        ) : rows.length === 0 ? (
          <p className="p-10 text-center text-sm text-slate-500">No records found.</p>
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
                {rows.map((r, i) => (
                  <tr key={i}>
                    {columns.map((col) => (
                      <td key={col} className="px-4 py-2.5 whitespace-nowrap">
                        {col.includes('date') && r[col] ? String(r[col]).slice(0, 10) : String(r[col] ?? '—')}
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
