import { FormEvent, useCallback, useEffect, useState } from 'react';
import { Banknote, Edit3, FileText, Percent, Plus, Printer, Receipt, Search, Trash2, X, XCircle } from 'lucide-react';
import { apiRequest } from '../../services/apiClient';
import { ErrorBanner, LoadingState } from '../../components/common/StateViews';
import { FeeReceiptModal, ReceiptViewData } from '../../components/ims/FeeReceiptModal';
import { DemandBillModal } from '../../components/ims/DemandBillModal';
import { usePageMeta } from '../../hooks/usePageMeta';

interface FeeAccountRow {
  id: number;
  student_id: number;
  student_code: string;
  student_name: string;
  mobile: string;
  course_name: string;
  batch_name: string;
  gross_fee: string;
  concession_amount: string;
  net_payable: string;
  total_paid: string;
  remaining_balance: string;
  advance_amount: string;
  status: string;
}

interface AccountDetailData {
  account: FeeAccountRow;
  installments: Array<{
    id: number;
    installment_number: number;
    title: string;
    due_date: string;
    amount_due: string;
    amount_paid: string;
    status: string;
  }>;
  payments: Array<{
    id: number;
    receipt_id: number | null;
    receipt_number: string | null;
    receipt_status: string | null;
    amount: string;
    payment_method: string;
    payment_date: string;
    status: string;
  }>;
  concessions: Array<{
    id: number;
    concession_type: string;
    calculated_amount: string;
    reason: string;
    approved_by_name: string;
  }>;
}

export function ImsFeeCollectionPage() {
  const [accounts, setAccounts] = useState<FeeAccountRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [receiptLookup, setReceiptLookup] = useState('');

  // Create Fee Account Modal
  const [showCreate, setShowCreate] = useState(false);
  const [students, setStudents] = useState<Array<{ id: number; student_id: string; full_name: string }>>([]);
  const [structures, setStructures] = useState<Array<{ id: number; name: string; course_name: string }>>([]);
  const [enrolments, setEnrolments] = useState<Array<{ id: number; course_name: string; batch_name: string }>>([]);
  const [selectedStudentId, setSelectedStudentId] = useState('');
  const [createForm, setCreateForm] = useState({ enrolmentId: '', feeStructureId: '', grossFee: '' });

  // Account Detail Modal
  const [detail, setDetail] = useState<AccountDetailData | null>(null);
  const [payForm, setPayForm] = useState({
    amount: '',
    paymentMethod: 'Cash' as 'Cash' | 'UPI' | 'Bank Transfer' | 'Other',
    paymentDate: new Date().toISOString().slice(0, 10),
    transactionRef: '',
    installmentId: '',
    isAdvance: false,
    remarks: '',
  });
  const [concForm, setConcForm] = useState({
    concessionType: 'fixed' as 'fixed' | 'percentage' | 'scholarship' | 'special',
    valueInput: '',
    reason: '',
  });
  const [grossEdit, setGrossEdit] = useState({ grossFee: '', reason: '' });
  const [accountActionBusy, setAccountActionBusy] = useState(false);

  // Cancel Receipt Modal
  const [cancelTarget, setCancelTarget] = useState<{ receiptId: number; receiptNumber: string } | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [processRefund, setProcessRefund] = useState(false);

  // Printable Receipt Modal
  const [receiptView, setReceiptView] = useState<{
    receipt: ReceiptViewData;
    institute: Record<string, string> | null;
  } | null>(null);
  const [showDemandBills, setShowDemandBills] = useState(false);

  usePageMeta('Fee Collection & Receipts — TZP IMS');

  const loadAccounts = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await apiRequest<{ accounts: FeeAccountRow[] }>(
        `/ims/fees/accounts${search ? `?q=${encodeURIComponent(search)}` : ''}`
      );
      setAccounts(res.data.accounts);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load fee accounts');
    } finally {
      setLoading(false);
    }
  }, [search]);

  useEffect(() => {
    void loadAccounts();
  }, [loadAccounts]);

  const openCreateModal = async () => {
    setShowCreate(true);
    try {
      const [sRes, fsRes] = await Promise.all([
        apiRequest<{ students: Array<{ id: number; student_id: string; full_name: string }> }>('/ims/students'),
        apiRequest<{ structures: Array<{ id: number; name: string; course_name: string }> }>('/ims/fees/structures'),
      ]);
      setStudents(sRes.data.students);
      setStructures(fsRes.data.structures);
    } catch {
      // ignore
    }
  };

  const handleSelectStudentForAccount = async (sid: string) => {
    setSelectedStudentId(sid);
    setCreateForm({ ...createForm, enrolmentId: '' });
    if (!sid) {
      setEnrolments([]);
      return;
    }
    try {
      const res = await apiRequest<{
        enrolments: Array<{ id: number; course_name: string; batch_name: string; status: string }>;
      }>(`/ims/students/${sid}`);
      setEnrolments(res.data.enrolments.filter((e) => e.status === 'active'));
    } catch {
      setEnrolments([]);
    }
  };

  const handleCreateAccount = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      await apiRequest('/ims/fees/accounts', {
        method: 'POST',
        body: JSON.stringify({
          enrolmentId: Number(createForm.enrolmentId),
          feeStructureId: createForm.feeStructureId ? Number(createForm.feeStructureId) : null,
          grossFee: createForm.grossFee ? Number(createForm.grossFee) : undefined,
        }),
      });
      setShowCreate(false);
      await loadAccounts();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create fee account');
    }
  };

  const openDetail = async (id: number) => {
    try {
      const res = await apiRequest<AccountDetailData>(`/ims/fees/accounts/${id}`);
      setDetail(res.data);
      setGrossEdit({ grossFee: String(res.data.account.gross_fee), reason: '' });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load account details');
    }
  };

  const openReceipt = async (receiptNumber: string) => {
    setError('');
    try {
      const res = await apiRequest<{ receipt: ReceiptViewData; institute: Record<string, string> | null }>(
        `/ims/fees/receipts/${encodeURIComponent(receiptNumber)}`
      );
      setReceiptView(res.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Receipt not found');
    }
  };

  const handleCollectPayment = async (e: FormEvent) => {
    e.preventDefault();
    if (!detail) return;
    setError('');
    try {
      const res = await apiRequest<{ receiptNumber: string }>('/ims/fees/payments', {
        method: 'POST',
        body: JSON.stringify({
          feeAccountId: detail.account.id,
          installmentId: payForm.installmentId ? Number(payForm.installmentId) : null,
          amount: Number(payForm.amount),
          paymentMethod: payForm.paymentMethod,
          paymentDate: payForm.paymentDate || undefined,
          transactionRef: payForm.transactionRef.trim() || null,
          isAdvance: payForm.isAdvance,
          remarks: payForm.remarks.trim() || null,
        }),
      });
      setPayForm({
        amount: '',
        paymentMethod: 'Cash',
        paymentDate: new Date().toISOString().slice(0, 10),
        transactionRef: '',
        installmentId: '',
        isAdvance: false,
        remarks: '',
      });
      await openDetail(detail.account.id);
      await loadAccounts();
      await openReceipt(res.data.receiptNumber);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to record payment');
    }
  };

  const handleApproveConcession = async (e: FormEvent) => {
    e.preventDefault();
    if (!detail) return;
    setError('');
    try {
      await apiRequest(`/ims/fees/accounts/${detail.account.id}/concessions`, {
        method: 'POST',
        body: JSON.stringify({
          concessionType: concForm.concessionType,
          valueInput: Number(concForm.valueInput),
          reason: concForm.reason.trim(),
        }),
      });
      setConcForm({ concessionType: 'fixed', valueInput: '', reason: '' });
      await openDetail(detail.account.id);
      await loadAccounts();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to apply concession');
    }
  };

  const handleCancelReceipt = async (e: FormEvent) => {
    e.preventDefault();
    if (!cancelTarget || !detail) return;
    setError('');
    try {
      await apiRequest(`/ims/fees/receipts/${cancelTarget.receiptId}/cancel`, {
        method: 'POST',
        body: JSON.stringify({
          reason: cancelReason,
          processRefund,
          refundMethod: 'Cash',
        }),
      });
      setCancelTarget(null);
      setCancelReason('');
      setProcessRefund(false);
      await openDetail(detail.account.id);
      await loadAccounts();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to cancel receipt');
    }
  };

  const handleUpdateGrossFee = async (e: FormEvent) => {
    e.preventDefault();
    if (!detail) return;
    setError('');
    setAccountActionBusy(true);
    try {
      await apiRequest(`/ims/fees/accounts/${detail.account.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          grossFee: Number(grossEdit.grossFee),
          reason: grossEdit.reason.trim() || 'Gross fee updated by Admin',
        }),
      });
      setGrossEdit((prev) => ({ ...prev, reason: '' }));
      await openDetail(detail.account.id);
      await loadAccounts();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update gross fee');
    } finally {
      setAccountActionBusy(false);
    }
  };

  const handleDeleteAccount = async () => {
    if (!detail) return;
    if (
      !window.confirm(
        `Delete fee account for ${detail.account.student_name} (${detail.account.course_name})? This cannot be undone.`
      )
    ) {
      return;
    }
    setError('');
    setAccountActionBusy(true);
    try {
      await apiRequest(`/ims/fees/accounts/${detail.account.id}`, {
        method: 'DELETE',
      });
      setDetail(null);
      await loadAccounts();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete fee account');
    } finally {
      setAccountActionBusy(false);
    }
  };

  const handleQuickMarkInstallmentPaid = async (inst: {
    id: number;
    amount_due: string;
    amount_paid: string;
    status: string;
    title: string;
  }) => {
    if (!detail || inst.status === 'Paid') return;
    const unpaid = Math.max(0, Math.round((Number(inst.amount_due) - Number(inst.amount_paid)) * 100) / 100);
    if (unpaid <= 0) return;
    setError('');
    setAccountActionBusy(true);
    try {
      const res = await apiRequest<{ receiptNumber: string }>('/ims/fees/payments', {
        method: 'POST',
        body: JSON.stringify({
          feeAccountId: detail.account.id,
          installmentId: inst.id,
          amount: unpaid,
          paymentMethod: 'Cash',
          paymentDate: payForm.paymentDate || new Date().toISOString().slice(0, 10),
          remarks: `Marked Paid via tick box (${inst.title})`,
        }),
      });
      await openDetail(detail.account.id);
      await loadAccounts();
      await openReceipt(res.data.receiptNumber);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to mark installment paid');
    } finally {
      setAccountActionBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-extrabold text-[#101C3A]">Fee Collection &amp; Receipts</h1>
          <p className="text-sm text-slate-600">
            Manage student fee accounts, partial/advance payments, concessions, and PDF receipts.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {accounts.length > 0 && (
            <button
              type="button"
              onClick={() => setShowDemandBills(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#101C3A] bg-white hover:bg-slate-50 px-4 py-2.5 text-xs font-extrabold text-[#101C3A] shadow-sm cursor-pointer"
            >
              <Printer className="h-4 w-4 text-[#F47721]" />
              Print Demand Bills ({accounts.length})
            </button>
          )}
          <button
            type="button"
            onClick={() => void openCreateModal()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#F47721] hover:bg-[#D94506] px-4 py-2.5 text-xs font-extrabold text-white shadow-sm cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            New Fee Account
          </button>
        </div>
      </div>

      {error && <ErrorBanner message={error} />}

      {/* Search & Verify Receipt */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 rounded-2xl border border-slate-200 bg-white p-4">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search student by name, TZP-STU ID, or mobile..."
            className="w-full rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-3 py-2 text-sm"
          />
        </div>
        <div className="flex gap-2">
          <input
            type="text"
            value={receiptLookup}
            onChange={(e) => setReceiptLookup(e.target.value)}
            placeholder="Verify / Reprint Receipt No. (e.g. TZP-RCPT-2026-00001)"
            className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm"
          />
          <button
            type="button"
            onClick={() => receiptLookup.trim() && void openReceipt(receiptLookup.trim())}
            className="inline-flex items-center gap-1 rounded-xl bg-[#101C3A] px-4 py-2 text-xs font-extrabold text-[#FFC928] cursor-pointer"
          >
            <Receipt className="h-4 w-4" />
            Verify
          </button>
        </div>
      </div>

      {/* Accounts Table */}
      <div className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
        {loading ? (
          <div className="p-8">
            <LoadingState message="Loading fee accounts..." />
          </div>
        ) : accounts.length === 0 ? (
          <p className="p-10 text-center text-sm text-slate-500">No student fee accounts found.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Student</th>
                  <th className="px-4 py-3">Course / Batch</th>
                  <th className="px-4 py-3 text-right">Net Fee</th>
                  <th className="px-4 py-3 text-right">Paid</th>
                  <th className="px-4 py-3 text-right">Balance</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {accounts.map((a) => (
                  <tr key={a.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <p className="font-bold text-[#101C3A]">{a.student_name}</p>
                      <p className="font-mono text-xs text-slate-500">{a.student_code}</p>
                    </td>
                    <td className="px-4 py-3 text-xs">
                      <p className="font-semibold text-[#101C3A]">{a.course_name}</p>
                      <p className="text-slate-500">{a.batch_name}</p>
                    </td>
                    <td className="px-4 py-3 text-right font-bold">
                      ₹{Number(a.net_payable).toLocaleString('en-IN')}
                    </td>
                    <td className="px-4 py-3 text-right font-bold text-[#16A36A]">
                      ₹{Number(a.total_paid).toLocaleString('en-IN')}
                    </td>
                    <td className="px-4 py-3 text-right font-extrabold text-[#F47721]">
                      ₹{Number(a.remaining_balance).toLocaleString('en-IN')}
                    </td>
                    <td className="px-4 py-3">
                      <span className="rounded-full bg-[#101C3A]/10 px-2.5 py-0.5 text-[11px] font-bold text-[#101C3A]">
                        {a.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => void openDetail(a.id)}
                        className="inline-flex items-center gap-1 rounded-lg bg-[#F47721] px-3 py-1.5 text-xs font-extrabold text-white cursor-pointer"
                      >
                        <Banknote className="h-3.5 w-3.5" />
                        Manage / Pay
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Create Fee Account Modal */}
      {showCreate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-extrabold text-[#101C3A]">Create Student Fee Account</h2>
              <button type="button" onClick={() => setShowCreate(false)}>
                <X className="h-5 w-5 text-slate-400" />
              </button>
            </div>
            <form onSubmit={handleCreateAccount} className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-[#101C3A] mb-1">Student *</label>
                <select
                  required
                  value={selectedStudentId}
                  onChange={(e) => void handleSelectStudentForAccount(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value="">Select Student</option>
                  {students.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.full_name} ({s.student_id})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-[#101C3A] mb-1">Course Enrolment *</label>
                <select
                  required
                  value={createForm.enrolmentId}
                  onChange={(e) => setCreateForm({ ...createForm, enrolmentId: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value="">Select Enrolment</option>
                  {enrolments.map((enr) => (
                    <option key={enr.id} value={enr.id}>
                      {enr.course_name} — {enr.batch_name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-[#101C3A] mb-1">Fee Structure (Optional)</label>
                <select
                  value={createForm.feeStructureId}
                  onChange={(e) => setCreateForm({ ...createForm, feeStructureId: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value="">Use Enrolment Agreed Fee</option>
                  {structures.map((fs) => (
                    <option key={fs.id} value={fs.id}>
                      {fs.name} ({fs.course_name})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-[#101C3A] mb-1">Custom Gross Fee ₹ (Optional)</label>
                <input
                  type="number"
                  min="0"
                  value={createForm.grossFee}
                  onChange={(e) => setCreateForm({ ...createForm, grossFee: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCreate(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-[#F47721] px-5 py-2 text-xs font-extrabold text-white cursor-pointer"
                >
                  Create Account
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Account Detail & Payment Modal */}
      {detail && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-4xl max-h-[90vh] flex flex-col rounded-2xl bg-white shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <div>
                <h2 className="text-lg font-extrabold text-[#101C3A]">
                  {detail.account.student_name} ({detail.account.student_code})
                </h2>
                <p className="text-xs text-slate-500">
                  {detail.account.course_name} • {detail.account.batch_name} • Remaining: ₹
                  {Number(detail.account.remaining_balance).toLocaleString('en-IN')}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={accountActionBusy}
                  onClick={() => void handleDeleteAccount()}
                  className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-2.5 py-1.5 text-xs font-bold text-[#DC3545] hover:bg-red-50 cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Delete Account
                </button>
                <button type="button" onClick={() => setDetail(null)}>
                  <X className="h-5 w-5 text-slate-400" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-6 text-xs">
              {error && <ErrorBanner message={error} />}
              {/* Edit Gross Fee (Fix Wrong Custom Amount) */}
              <form
                onSubmit={handleUpdateGrossFee}
                className="rounded-xl border border-[#101C3A]/15 bg-white p-4 space-y-2.5"
              >
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-extrabold text-[#101C3A] flex items-center gap-1.5">
                    <Edit3 className="h-4 w-4 text-[#F47721]" />
                    Edit Gross Fee (Recalculates All Installments)
                  </h3>
                  <span className="text-[11px] font-bold text-slate-500">
                    Current Gross: ₹{Number(detail.account.gross_fee).toLocaleString('en-IN')}
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    required
                    value={grossEdit.grossFee}
                    onChange={(e) => setGrossEdit({ ...grossEdit, grossFee: e.target.value })}
                    placeholder="New Gross Fee (₹) *"
                    className="rounded-xl border border-slate-300 px-3 py-2 text-xs font-bold"
                  />
                  <input
                    value={grossEdit.reason}
                    onChange={(e) => setGrossEdit({ ...grossEdit, reason: e.target.value })}
                    placeholder="Reason (Optional)"
                    className="rounded-xl border border-slate-300 px-3 py-2 text-xs"
                  />
                  <button
                    type="submit"
                    disabled={accountActionBusy}
                    className="rounded-xl bg-[#101C3A] px-4 py-2 text-xs font-extrabold text-[#FFC928] cursor-pointer"
                  >
                    {accountActionBusy ? 'Updating...' : 'Update Gross Fee'}
                  </button>
                </div>
              </form>
              {/* Collect Payment Form */}
              <form
                onSubmit={handleCollectPayment}
                className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3"
              >
                <h3 className="text-sm font-extrabold text-[#101C3A] flex items-center gap-1.5">
                  <Banknote className="h-4 w-4 text-[#F47721]" />
                  Record Offline Payment
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-5 gap-3">
                  <input
                    type="number"
                    min="1"
                    step="0.01"
                    required
                    value={payForm.amount}
                    onChange={(e) => setPayForm({ ...payForm, amount: e.target.value })}
                    placeholder="Amount ₹ *"
                    className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold"
                  />
                  <select
                    value={payForm.paymentMethod}
                    onChange={(e) =>
                      setPayForm({
                        ...payForm,
                        paymentMethod: e.target.value as typeof payForm.paymentMethod,
                      })
                    }
                    className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold"
                  >
                    <option value="Cash">Cash</option>
                    <option value="UPI">UPI</option>
                    <option value="Bank Transfer">Bank Transfer</option>
                    <option value="Other">Other</option>
                  </select>
                  <input
                    type="date"
                    required
                    value={payForm.paymentDate}
                    onChange={(e) => setPayForm({ ...payForm, paymentDate: e.target.value })}
                    title="Payment Date (Back-date supported)"
                    className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold"
                  />
                  <input
                    value={payForm.transactionRef}
                    onChange={(e) => setPayForm({ ...payForm, transactionRef: e.target.value })}
                    placeholder="UTR / Ref (Optional)"
                    className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                  />
                  <button
                    type="submit"
                    className="rounded-xl bg-[#16A36A] px-4 py-2 text-xs font-extrabold text-white cursor-pointer"
                  >
                    Collect &amp; Issue Receipt
                  </button>
                </div>
              </form>

              {/* Installments */}
              <div>
                <h3 className="text-sm font-extrabold text-[#101C3A] mb-2">Installment Schedule</h3>
                <div className="overflow-x-auto rounded-xl border border-slate-200">
                  <table className="w-full text-left">
                    <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase">
                      <tr>
                        <th className="px-3 py-2 text-center">Paid</th>
                        <th className="px-3 py-2">Title</th>
                        <th className="px-3 py-2">Due Date</th>
                        <th className="px-3 py-2 text-right">Due</th>
                        <th className="px-3 py-2 text-right">Paid</th>
                        <th className="px-3 py-2">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {detail.installments.map((inst) => (
                        <tr key={inst.id}>
                          <td className="px-3 py-2 text-center">
                            <input
                              type="checkbox"
                              checked={inst.status === 'Paid'}
                              disabled={inst.status === 'Paid' || accountActionBusy}
                              onChange={() => void handleQuickMarkInstallmentPaid(inst)}
                              title={inst.status === 'Paid' ? 'Already Paid' : 'Tick to mark this installment Paid'}
                              className="h-4 w-4 accent-[#16A36A] cursor-pointer"
                            />
                          </td>
                          <td className="px-3 py-2 font-bold">{inst.title}</td>
                          <td className="px-3 py-2 font-mono">{String(inst.due_date).slice(0, 10)}</td>
                          <td className="px-3 py-2 text-right">₹{Number(inst.amount_due).toLocaleString('en-IN')}</td>
                          <td className="px-3 py-2 text-right text-[#16A36A] font-bold">
                            ₹{Number(inst.amount_paid).toLocaleString('en-IN')}
                          </td>
                          <td className="px-3 py-2 font-bold">{inst.status}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Approve Concession */}
              <form
                onSubmit={handleApproveConcession}
                className="rounded-xl border border-slate-200 p-4 space-y-3"
              >
                <h3 className="text-sm font-extrabold text-[#101C3A] flex items-center gap-1.5">
                  <Percent className="h-4 w-4 text-[#F47721]" />
                  Approve Concession / Scholarship
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                  <select
                    value={concForm.concessionType}
                    onChange={(e) =>
                      setConcForm({
                        ...concForm,
                        concessionType: e.target.value as typeof concForm.concessionType,
                      })
                    }
                    className="rounded-xl border border-slate-300 px-3 py-2 text-xs font-bold"
                  >
                    <option value="fixed">Fixed Amount (₹)</option>
                    <option value="percentage">Percentage (%)</option>
                    <option value="scholarship">Scholarship (₹)</option>
                    <option value="special">Special Concession (₹)</option>
                  </select>
                  <input
                    type="number"
                    min="1"
                    required
                    value={concForm.valueInput}
                    onChange={(e) => setConcForm({ ...concForm, valueInput: e.target.value })}
                    placeholder="Value"
                    className="rounded-xl border border-slate-300 px-3 py-2 text-xs"
                  />
                  <input
                    required
                    value={concForm.reason}
                    onChange={(e) => setConcForm({ ...concForm, reason: e.target.value })}
                    placeholder="Approval reason *"
                    className="rounded-xl border border-slate-300 px-3 py-2 text-xs"
                  />
                  <button
                    type="submit"
                    className="rounded-xl bg-[#101C3A] px-4 py-2 text-xs font-extrabold text-[#FFC928] cursor-pointer"
                  >
                    Approve Concession
                  </button>
                </div>
              </form>

              {/* Payments & Receipts */}
              <div>
                <h3 className="text-sm font-extrabold text-[#101C3A] mb-2">
                  Payment &amp; Receipt History
                </h3>
                {detail.payments.length === 0 ? (
                  <p className="text-slate-500">No payments recorded yet.</p>
                ) : (
                  <div className="space-y-2">
                    {detail.payments.map((p) => (
                      <div
                        key={p.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 p-3"
                      >
                        <div>
                          <p className="font-bold text-[#101C3A]">
                            ₹{Number(p.amount).toLocaleString('en-IN')} via {p.payment_method}
                          </p>
                          <p className="font-mono text-[11px] text-slate-500">
                            {p.receipt_number} • {String(p.payment_date).slice(0, 10)} • {p.receipt_status}
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          {p.receipt_number && (
                            <button
                              type="button"
                              onClick={() => void openReceipt(p.receipt_number!)}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 font-bold text-[#101C3A] cursor-pointer"
                            >
                              <FileText className="h-3.5 w-3.5" />
                              Receipt
                            </button>
                          )}
                          {p.receipt_id && p.receipt_status === 'Issued' && (
                            <button
                              type="button"
                              onClick={() =>
                                setCancelTarget({
                                  receiptId: p.receipt_id!,
                                  receiptNumber: p.receipt_number!,
                                })
                              }
                              className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-2.5 py-1 font-bold text-[#DC3545] cursor-pointer"
                            >
                              <XCircle className="h-3.5 w-3.5" />
                              Cancel
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Cancel Receipt Modal */}
      {cancelTarget && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
            <h3 className="text-base font-extrabold text-[#101C3A]">
              Cancel Receipt {cancelTarget.receiptNumber}
            </h3>
            <form onSubmit={handleCancelReceipt} className="mt-4 space-y-3">
              <textarea
                required
                rows={2}
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                placeholder="Reason for cancellation *"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
              <label className="flex items-center gap-2 text-xs font-bold text-[#101C3A]">
                <input
                  type="checkbox"
                  checked={processRefund}
                  onChange={(e) => setProcessRefund(e.target.checked)}
                  className="accent-[#F47721]"
                />
                Record Cash Refund Entry simultaneously
              </label>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCancelTarget(null)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold"
                >
                  Close
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-[#DC3545] px-4 py-2 text-xs font-extrabold text-white cursor-pointer"
                >
                  Confirm Cancellation
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Printable Receipt Modal */}
      {receiptView && (
        <FeeReceiptModal
          receipt={receiptView.receipt}
          institute={receiptView.institute}
          onClose={() => setReceiptView(null)}
        />
      )}

      {/* Bulk Demand Bills Modal (4 per A4 page) */}
      {showDemandBills && (
        <DemandBillModal
          accounts={accounts}
          onClose={() => setShowDemandBills(false)}
        />
      )}
    </div>
  );
}
