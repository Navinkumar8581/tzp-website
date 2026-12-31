import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, Banknote, Calendar, CreditCard, FileSpreadsheet, TrendingUp, Wallet } from 'lucide-react';
import { apiRequest } from '../../services/apiClient';
import { ErrorBanner, LoadingState } from '../../components/common/StateViews';
import { usePageMeta } from '../../hooks/usePageMeta';

interface FeeDashboardData {
  today: string;
  month: string;
  summary: {
    totalDemand: number;
    totalCollected: number;
    totalOutstanding: number;
    todayCollection: number;
    monthlyCollection: number;
    monthlyExpected?: number;
    monthlyInstallmentPaid?: number;
    monthlyPending?: number;
    overdueCount: number;
    overdueAmount: number;
  };
  courseSummary: Array<{
    id: number;
    course_name: string;
    demand: string;
    collected: string;
    outstanding: string;
  }>;
  methodSummary: Array<{
    payment_method: string;
    tx_count: number;
    total_amount: string;
  }>;
  upcomingInstallments: Array<{
    id: number;
    title: string;
    due_date: string;
    amount_due: string;
    amount_paid: string;
    student_code: string;
    student_name: string;
    course_name: string;
  }>;
}

export function ImsFeesDashboardPage() {
  const [data, setData] = useState<FeeDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  usePageMeta('Fee Dashboard — TZP IMS');

  useEffect(() => {
    apiRequest<FeeDashboardData>('/ims/fees/dashboard')
      .then((res) => setData(res.data))
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load fee dashboard'))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <LoadingState message="Loading Fee Dashboard..." />;
  if (error) return <ErrorBanner message={error} />;
  if (!data) return null;

  const { summary, courseSummary, methodSummary, upcomingInstallments } = data;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-extrabold text-[#101C3A]">Fee &amp; Installment Dashboard</h1>
          <p className="text-sm text-slate-600">
            Real-time fee demand, collections, pending balances, and overdue tracking.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            to="/ims/admin/fees/collect"
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#F47721] hover:bg-[#D94506] px-4 py-2 text-xs font-extrabold text-white shadow-sm"
          >
            <Banknote className="h-4 w-4" />
            Collect Fee / Accounts
          </Link>
          <Link
            to="/ims/admin/fees/structures"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-extrabold text-[#101C3A]"
          >
            Fee Structures
          </Link>
          <Link
            to="/ims/admin/fees/reports"
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#101C3A] px-4 py-2 text-xs font-extrabold text-[#FFC928]"
          >
            <FileSpreadsheet className="h-4 w-4" />
            Reports
          </Link>
        </div>
      </div>

      {/* Monthly Target vs Received vs Pending */}
      <div className="rounded-2xl border border-[#101C3A]/15 bg-white p-5 shadow-xs space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div>
            <h2 className="text-base font-extrabold text-[#101C3A]">
              Monthly Collection Summary ({data.month})
            </h2>
            <p className="text-xs text-slate-500">
              Expected installments due this month vs received vs remaining pending.
            </p>
          </div>
          <span className="inline-flex items-center rounded-full bg-[#101C3A] px-3 py-1 text-xs font-extrabold text-[#FFC928] w-fit">
            {summary.monthlyExpected && summary.monthlyExpected > 0
              ? `${Math.min(100, Math.round((summary.monthlyCollection / summary.monthlyExpected) * 100))}% Collected`
              : 'No installments due this month'}
          </span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5">
            <p className="text-[11px] font-bold uppercase text-slate-500">Expected This Month</p>
            <p className="text-xl font-extrabold text-[#101C3A] mt-0.5">
              ₹{(summary.monthlyExpected ?? 0).toLocaleString('en-IN')}
            </p>
          </div>
          <div className="rounded-xl bg-[#ECFDF5] border border-[#16A36A]/30 p-3.5">
            <p className="text-[11px] font-bold uppercase text-[#16A36A]">Received This Month</p>
            <p className="text-xl font-extrabold text-[#16A36A] mt-0.5">
              ₹{summary.monthlyCollection.toLocaleString('en-IN')}
            </p>
          </div>
          <div className="rounded-xl bg-[#FFF8EB] border border-[#F47721]/30 p-3.5">
            <p className="text-[11px] font-bold uppercase text-[#F47721]">Pending This Month</p>
            <p className="text-xl font-extrabold text-[#F47721] mt-0.5">
              ₹{(summary.monthlyPending ?? 0).toLocaleString('en-IN')}
            </p>
          </div>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-3 gap-4">
        <FeeKpi label="Total Fee Demand" value={summary.totalDemand} icon={Wallet} tone="navy" />
        <FeeKpi label="Total Collected" value={summary.totalCollected} icon={TrendingUp} tone="green" />
        <FeeKpi label="Total Outstanding" value={summary.totalOutstanding} icon={AlertCircle} tone="orange" />
        <FeeKpi label="Today's Collection" value={summary.todayCollection} icon={Banknote} tone="green" />
        <FeeKpi label={`Monthly (${data.month})`} value={summary.monthlyCollection} icon={Calendar} tone="navy" />
        <FeeKpi
          label={`Overdue (${summary.overdueCount})`}
          value={summary.overdueAmount}
          icon={CreditCard}
          tone="red"
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Course-wise Collection */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-3">
          <h2 className="text-base font-extrabold text-[#101C3A]">Course-wise Fee Collection</h2>
          {courseSummary.length === 0 ? (
            <p className="text-xs text-slate-500 py-6 text-center">No fee accounts created yet.</p>
          ) : (
            <div className="space-y-3">
              {courseSummary.map((c) => {
                const demand = Number(c.demand) || 1;
                const pct = Math.min(100, Math.round((Number(c.collected) / demand) * 100));
                return (
                  <div key={c.id} className="space-y-1 text-xs">
                    <div className="flex justify-between font-bold">
                      <span className="text-[#101C3A]">{c.course_name}</span>
                      <span className="text-slate-600">
                        ₹{Number(c.collected).toLocaleString('en-IN')} / ₹
                        {Number(c.demand).toLocaleString('en-IN')} ({pct}%)
                      </span>
                    </div>
                    <div className="h-2.5 w-full rounded-full bg-slate-100 overflow-hidden">
                      <div className="h-full rounded-full bg-[#16A36A]" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Payment Method Summary */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-3">
          <h2 className="text-base font-extrabold text-[#101C3A]">Payment Method Summary</h2>
          {methodSummary.length === 0 ? (
            <p className="text-xs text-slate-500 py-6 text-center">No payments recorded yet.</p>
          ) : (
            <div className="grid grid-cols-2 gap-3">
              {methodSummary.map((m) => (
                <div key={m.payment_method} className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                  <p className="text-xs font-bold text-slate-500">{m.payment_method}</p>
                  <p className="mt-1 text-lg font-extrabold text-[#101C3A]">
                    ₹{Number(m.total_amount).toLocaleString('en-IN')}
                  </p>
                  <p className="text-[11px] text-slate-500">{m.tx_count} transaction(s)</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Upcoming Installments */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <h2 className="text-base font-extrabold text-[#101C3A] mb-3">Upcoming &amp; Due Installments</h2>
        {upcomingInstallments.length === 0 ? (
          <p className="text-xs text-slate-500 py-4 text-center">No pending installments.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 text-slate-500 uppercase">
                <tr>
                  <th className="py-2">Student</th>
                  <th className="py-2">Course</th>
                  <th className="py-2">Installment</th>
                  <th className="py-2">Due Date</th>
                  <th className="py-2 text-right">Due Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {upcomingInstallments.map((inst) => (
                  <tr key={inst.id}>
                    <td className="py-2.5 font-bold text-[#101C3A]">
                      {inst.student_name}{' '}
                      <span className="font-mono text-slate-400">({inst.student_code})</span>
                    </td>
                    <td className="py-2.5 text-slate-600">{inst.course_name}</td>
                    <td className="py-2.5">{inst.title}</td>
                    <td className="py-2.5 font-mono">{String(inst.due_date).slice(0, 10)}</td>
                    <td className="py-2.5 text-right font-extrabold text-[#F47721]">
                      ₹{(Number(inst.amount_due) - Number(inst.amount_paid)).toLocaleString('en-IN')}
                    </td>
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

function FeeKpi({
  label,
  value,
  icon: Icon,
  tone,
}: {
  label: string;
  value: number;
  icon: React.ComponentType<{ className?: string }>;
  tone: 'navy' | 'green' | 'orange' | 'red';
}) {
  const styles = {
    navy: 'bg-[#101C3A]/10 text-[#101C3A]',
    green: 'bg-[#16A36A]/15 text-[#16A36A]',
    orange: 'bg-[#F47721]/15 text-[#F47721]',
    red: 'bg-[#DC3545]/15 text-[#DC3545]',
  }[tone];

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">{label}</span>
        <div className={`rounded-lg p-1.5 ${styles}`}>
          <Icon className="h-4 w-4" />
        </div>
      </div>
      <p className="mt-2 text-2xl font-extrabold text-[#101C3A]">
        ₹{value.toLocaleString('en-IN')}
      </p>
    </div>
  );
}
