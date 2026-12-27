import { useEffect, useState } from 'react';
import { Download, Eye, Search, X } from 'lucide-react';
import { apiRequest, getApiBaseUrl } from '../../services/apiClient';
import type { AdmissionRecord, AdmissionStatus } from '../../types';
import { EmptyState, ErrorBanner, LoadingState, SuccessBanner } from '../../components/common/StateViews';
import { usePageMeta } from '../../hooks/usePageMeta';

const STATUS_LIST: AdmissionStatus[] = ['New', 'Contacted', 'Under Review', 'Approved', 'Rejected'];

export function AdminAdmissionsPage() {
  const [items, setItems] = useState<AdmissionRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [catFilter, setCatFilter] = useState('');
  const [selected, setSelected] = useState<AdmissionRecord | null>(null);
  const [newStatus, setNewStatus] = useState<AdmissionStatus>('New');
  const [notes, setNotes] = useState('');

  usePageMeta('Admission Applications');

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams({ limit: '50' });
      if (search.trim()) params.set('q', search.trim());
      if (statusFilter) params.set('status', statusFilter);
      if (catFilter) params.set('category', catFilter);
      const res = await apiRequest<AdmissionRecord[]>(`/admin/admissions?${params.toString()}`);
      setItems(res.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load admissions');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, [statusFilter, catFilter]);

  const handleOpenDetail = (rec: AdmissionRecord) => {
    setSelected(rec);
    setNewStatus(rec.status);
    setNotes(rec.admin_notes || '');
    setSuccess('');
    setError('');
  };

  const handleUpdateStatus = async () => {
    if (!selected) return;
    try {
      await apiRequest(`/admin/admissions/${selected.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status: newStatus, admin_notes: notes }),
      });
      setSuccess(`आवेदन ${selected.application_number} का status अपडेट हुआ।`);
      setSelected(null);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Status update failed');
    }
  };

  const handleCsvExport = () => {
    window.open(`${getApiBaseUrl()}/admin/admissions/export/csv`, '_blank', 'noopener');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-[#171717]">Admission Applications</h1>
          <p className="text-sm text-slate-600">केवल अधिकृत Admin के लिए निजी रिकॉर्ड।</p>
        </div>
        <button
          type="button"
          onClick={handleCsvExport}
          className="inline-flex items-center gap-2 rounded-xl bg-[#171717] px-4 py-2.5 text-sm font-bold text-white hover:bg-[#262626]"
        >
          <Download className="h-4 w-4" />
          Export CSV (Admin Only)
        </button>
      </div>

      {/* Filters */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-4 rounded-2xl border border-slate-200 bg-white p-4">
        <div className="relative sm:col-span-2">
          <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && void load()}
            placeholder="नाम, मोबाइल या Application Number खोजें..."
            className="w-full rounded-xl border border-slate-300 py-2.5 pl-9 pr-3 text-sm"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-xl border border-slate-300 px-3 py-2.5 text-sm bg-white"
        >
          <option value="">All Status</option>
          {STATUS_LIST.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
        <select
          value={catFilter}
          onChange={(e) => setCatFilter(e.target.value)}
          className="rounded-xl border border-slate-300 px-3 py-2.5 text-sm bg-white"
        >
          <option value="">All Categories</option>
          <option value="computer_course">Computer Course</option>
          <option value="coaching_class">Coaching Classes</option>
        </select>
      </div>

      {error && <ErrorBanner message={error} />}
      {success && <SuccessBanner message={success} />}

      {loading ? (
        <LoadingState />
      ) : items.length === 0 ? (
        <EmptyState
          title="कोई आवेदन नहीं मिला"
          description="अभी फ़िल्टर से मेल खाने वाला कोई प्रवेश आवेदन उपलब्ध नहीं है।"
        />
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">App No.</th>
                <th className="px-4 py-3">Student</th>
                <th className="px-4 py-3">Category / Program</th>
                <th className="px-4 py-3">Mobile</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {items.map((a) => (
                <tr key={a.id}>
                  <td className="px-4 py-3 font-mono text-xs font-bold">{a.application_number}</td>
                  <td className="px-4 py-3">
                    <p className="font-bold text-[#171717]">{a.student_full_name}</p>
                    <p className="text-xs text-slate-500">Guardian: {a.father_guardian_name}</p>
                  </td>
                  <td className="px-4 py-3">
                    <p className="text-xs font-semibold text-[#F4510B]">
                      {a.admission_category === 'computer_course' ? 'Computer Course' : 'Coaching Class'}
                    </p>
                    <p className="text-slate-700">{a.selected_program_name}</p>
                  </td>
                  <td className="px-4 py-3 text-xs">
                    <p>{a.student_mobile}</p>
                    <p className="text-slate-500">P: {a.parent_mobile}</p>
                  </td>
                  <td className="px-4 py-3">
                    <span className="rounded-full bg-[#171717]/5 px-2.5 py-1 text-xs font-bold text-[#171717]">
                      {a.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => handleOpenDetail(a)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-bold hover:bg-slate-50"
                    >
                      <Eye className="h-3.5 w-3.5" />
                      View / Update
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Detail & Status Modal */}
      {selected && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
          onClick={() => setSelected(null)}
        >
          <div
            className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-3xl bg-white p-6 sm:p-8 shadow-2xl space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 border-b border-slate-200 pb-4">
              <div>
                <p className="font-mono text-xs font-bold text-[#F4510B]">{selected.application_number}</p>
                <h2 className="text-xl font-extrabold text-[#171717]">{selected.student_full_name}</h2>
              </div>
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="rounded-lg p-1.5 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <dl className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
              <div><dt className="text-xs text-slate-500">Program</dt><dd className="font-bold">{selected.selected_program_name}</dd></div>
              <div><dt className="text-xs text-slate-500">Board</dt><dd className="font-bold">{selected.board_selection}</dd></div>
              <div><dt className="text-xs text-slate-500">Student Mobile</dt><dd className="font-bold">{selected.student_mobile}</dd></div>
              <div><dt className="text-xs text-slate-500">Parent Mobile</dt><dd className="font-bold">{selected.parent_mobile}</dd></div>
              <div><dt className="text-xs text-slate-500">Father / Guardian</dt><dd className="font-bold">{selected.father_guardian_name}</dd></div>
              <div><dt className="text-xs text-slate-500">WhatsApp / Email</dt><dd>{selected.whatsapp_number || '—'} / {selected.email || '—'}</dd></div>
              <div className="sm:col-span-2"><dt className="text-xs text-slate-500">Address</dt><dd>{selected.full_address}</dd></div>
              {selected.additional_message && (
                <div className="sm:col-span-2"><dt className="text-xs text-slate-500">Message</dt><dd>{selected.additional_message}</dd></div>
              )}
            </dl>

            <div className="border-t border-slate-200 pt-4 space-y-3">
              <div>
                <label className="block text-xs font-bold mb-1">Update Application Status</label>
                <select
                  value={newStatus}
                  onChange={(e) => setNewStatus(e.target.value as AdmissionStatus)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
                >
                  {STATUS_LIST.map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">Admin Notes (Internal Only)</label>
                <textarea
                  rows={3}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <button
                type="button"
                onClick={() => void handleUpdateStatus()}
                className="w-full rounded-xl bg-[#F4510B] py-3 text-sm font-bold text-white hover:bg-[#D94506]"
              >
                Save Status Update
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
