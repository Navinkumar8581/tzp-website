import { FormEvent, useCallback, useEffect, useState } from 'react';
import { Edit3, Plus, X } from 'lucide-react';
import { apiRequest } from '../../services/apiClient';
import { ErrorBanner, LoadingState } from '../../components/common/StateViews';
import { usePageMeta } from '../../hooks/usePageMeta';

interface FeeStructure {
  id: number;
  course_id: number;
  course_name: string;
  batch_id: number | null;
  batch_name: string | null;
  name: string;
  admission_fee: string;
  monthly_fee: string;
  total_course_fee: string;
  installment_count: number;
  late_fee_per_day: string;
  grace_days: number;
  is_active: number;
  version: number;
}

export function ImsFeeStructuresPage() {
  const [structures, setStructures] = useState<FeeStructure[]>([]);
  const [courses, setCourses] = useState<Array<{ id: number; name: string }>>([]);
  const [batches, setBatches] = useState<Array<{ id: number; course_id: number; name: string }>>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<FeeStructure | null>(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    courseId: '',
    batchId: '',
    name: '',
    admissionFee: '500',
    monthlyFee: '0',
    totalCourseFee: '6000',
    installmentCount: '3',
    lateFeePerDay: '0',
    graceDays: '5',
  });

  usePageMeta('Fee Structures — TZP IMS');

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [fRes, cRes, bRes] = await Promise.all([
        apiRequest<{ structures: FeeStructure[] }>('/ims/fees/structures'),
        apiRequest<{ courses: Array<{ id: number; name: string }> }>('/ims/courses?active=true'),
        apiRequest<{ batches: Array<{ id: number; course_id: number; name: string }> }>('/ims/batches'),
      ]);
      setStructures(fRes.data.structures);
      setCourses(cRes.data.courses);
      setBatches(bRes.data.batches);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load fee structures');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const openCreate = () => {
    setEditing(null);
    setForm({
      courseId: courses[0] ? String(courses[0].id) : '',
      batchId: '',
      name: '',
      admissionFee: '500',
      monthlyFee: '0',
      totalCourseFee: '6000',
      installmentCount: '3',
      lateFeePerDay: '0',
      graceDays: '5',
    });
    setModalOpen(true);
  };

  const openEdit = (fs: FeeStructure) => {
    setEditing(fs);
    setForm({
      courseId: String(fs.course_id),
      batchId: fs.batch_id ? String(fs.batch_id) : '',
      name: fs.name,
      admissionFee: String(fs.admission_fee),
      monthlyFee: String(fs.monthly_fee),
      totalCourseFee: String(fs.total_course_fee),
      installmentCount: String(fs.installment_count),
      lateFeePerDay: String(fs.late_fee_per_day),
      graceDays: String(fs.grace_days),
    });
    setModalOpen(true);
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      const payload = {
        courseId: Number(form.courseId),
        batchId: form.batchId ? Number(form.batchId) : null,
        name: form.name.trim(),
        admissionFee: Number(form.admissionFee) || 0,
        monthlyFee: Number(form.monthlyFee) || 0,
        totalCourseFee: Number(form.totalCourseFee) || 0,
        installmentCount: Number(form.installmentCount) || 1,
        lateFeePerDay: Number(form.lateFeePerDay) || 0,
        graceDays: Number(form.graceDays) || 0,
      };
      if (editing) {
        await apiRequest(`/ims/fees/structures/${editing.id}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
      } else {
        await apiRequest('/ims/fees/structures', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
      }
      setModalOpen(false);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save fee structure');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-extrabold text-[#101C3A]">Fee Structures</h1>
          <p className="text-sm text-slate-600">
            Configure course-wise and batch-wise fee plans, installments, and late fee rules.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#F47721] hover:bg-[#D94506] px-4 py-2.5 text-xs font-extrabold text-white shadow-sm cursor-pointer"
        >
          <Plus className="h-4 w-4" />
          New Fee Structure
        </button>
      </div>

      {error && <ErrorBanner message={error} />}

      {loading ? (
        <LoadingState message="Loading fee structures..." />
      ) : structures.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
          No fee structures configured yet.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {structures.map((fs) => (
            <div key={fs.id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-2">
              <div className="flex items-start justify-between">
                <span className="text-[11px] font-bold text-[#F47721]">v{fs.version}</span>
                <button
                  type="button"
                  onClick={() => openEdit(fs)}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-bold text-[#101C3A] cursor-pointer"
                >
                  <Edit3 className="h-3 w-3" />
                  Edit
                </button>
              </div>
              <h2 className="text-base font-extrabold text-[#101C3A]">{fs.name}</h2>
              <p className="text-xs font-semibold text-slate-500">
                {fs.course_name} {fs.batch_name ? `• ${fs.batch_name}` : '• All Batches'}
              </p>
              <div className="pt-2 border-t border-slate-100 text-xs space-y-1">
                <p>Course Fee: <span className="font-bold">₹{Number(fs.total_course_fee).toLocaleString('en-IN')}</span></p>
                {Number(fs.monthly_fee) > 0 && (
                  <p>Monthly Fee: <span className="font-bold text-[#F47721]">₹{Number(fs.monthly_fee).toLocaleString('en-IN')}/month</span></p>
                )}
                <p>Admission Fee: <span className="font-bold">₹{Number(fs.admission_fee).toLocaleString('en-IN')}</span></p>
                <p>Installments: <span className="font-bold">{fs.installment_count}</span> • Late Fee: ₹{fs.late_fee_per_day}/day</p>
              </div>
            </div>
          ))}
        </div>
      )}

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-extrabold text-[#101C3A]">
                {editing ? 'Edit Fee Structure' : 'Create Fee Structure'}
              </h2>
              <button type="button" onClick={() => setModalOpen(false)}>
                <X className="h-5 w-5 text-slate-400" />
              </button>
            </div>
            <form onSubmit={handleSave} className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-[#101C3A] mb-1">Structure Name *</label>
                <input
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="e.g. Standard 3-Installment Plan"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-[#101C3A] mb-1">Course *</label>
                  <select
                    required
                    value={form.courseId}
                    onChange={(e) => setForm({ ...form, courseId: e.target.value, batchId: '' })}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  >
                    {courses.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#101C3A] mb-1">Batch (Optional)</label>
                  <select
                    value={form.batchId}
                    onChange={(e) => setForm({ ...form, batchId: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  >
                    <option value="">All Batches</option>
                    {batches
                      .filter((b) => !form.courseId || b.course_id === Number(form.courseId))
                      .map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.name}
                        </option>
                      ))}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs font-bold text-[#101C3A] mb-1">Monthly Fee (₹)</label>
                  <input
                    type="number"
                    min="0"
                    value={form.monthlyFee}
                    onChange={(e) => {
                      const monthly = e.target.value;
                      const mNum = Number(monthly) || 0;
                      const count = Number(form.installmentCount) || 1;
                      setForm({
                        ...form,
                        monthlyFee: monthly,
                        totalCourseFee: mNum > 0 ? String(mNum * count) : form.totalCourseFee,
                      });
                    }}
                    placeholder="e.g. 500"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#101C3A] mb-1">Installments (Months) *</label>
                  <input
                    type="number"
                    min="1"
                    max="36"
                    required
                    value={form.installmentCount}
                    onChange={(e) => {
                      const countStr = e.target.value;
                      const count = Number(countStr) || 1;
                      const mNum = Number(form.monthlyFee) || 0;
                      setForm({
                        ...form,
                        installmentCount: countStr,
                        totalCourseFee: mNum > 0 ? String(mNum * count) : form.totalCourseFee,
                      });
                    }}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#101C3A] mb-1">Total Course Fee (₹) *</label>
                  <input
                    type="number"
                    min="0"
                    required
                    value={form.totalCourseFee}
                    onChange={(e) => setForm({ ...form, totalCourseFee: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#101C3A] mb-1">Admission Fee (₹)</label>
                  <input
                    type="number"
                    min="0"
                    value={form.admissionFee}
                    onChange={(e) => setForm({ ...form, admissionFee: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-[#101C3A] mb-1">Late Fine / Day (₹)</label>
                  <input
                    type="number"
                    min="0"
                    value={form.lateFeePerDay}
                    onChange={(e) => setForm({ ...form, lateFeePerDay: e.target.value })}
                    placeholder="0"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#101C3A] mb-1">Grace Days</label>
                  <input
                    type="number"
                    min="0"
                    value={form.graceDays}
                    onChange={(e) => setForm({ ...form, graceDays: e.target.value })}
                    placeholder="5"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>
              <p className="text-[11px] text-slate-500">
                Tip for Monthly Fees: Enter <strong>Monthly Fee</strong> (e.g. ₹500) and <strong>Installments</strong> (e.g. 12 months) — Total Course Fee auto-calculates (₹6,000) into 12 monthly installments. Set Late Fine to <code>0</code> if you don't charge a daily fine.
              </p>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-xl bg-[#F47721] px-5 py-2 text-xs font-extrabold text-white cursor-pointer"
                >
                  {saving ? 'Saving...' : 'Save Structure'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
