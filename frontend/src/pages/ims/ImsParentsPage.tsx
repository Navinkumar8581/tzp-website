import { FormEvent, useCallback, useEffect, useState } from 'react';
import { KeyRound, Link2, Plus, Search, Unlink, UserCheck, UserX, Users, X } from 'lucide-react';
import { apiRequest, formatApiError } from '../../services/apiClient';
import { ErrorBanner, LoadingState } from '../../components/common/StateViews';
import { usePageMeta } from '../../hooks/usePageMeta';

interface ParentRow {
  id: number;
  parent_code: string;
  username: string;
  full_name: string;
  relation_type: 'Father' | 'Mother' | 'Guardian';
  mobile: string;
  email: string | null;
  is_active: number;
  linked_children_count: number;
  linked_children_summary: string | null;
}

interface StudentOption {
  id: number;
  student_id: string;
  full_name: string;
}

interface ParentDetailData {
  parent: ParentRow;
  children: Array<{
    link_id: number;
    student_db_id: number;
    student_id: string;
    full_name: string;
    relationship: string;
    mobile: string;
  }>;
  history: Array<{
    id: number;
    action: string;
    student_name: string;
    student_code: string;
    relationship: string;
    notes: string | null;
    created_at: string;
  }>;
}

export function ImsParentsPage() {
  const [parents, setParents] = useState<ParentRow[]>([]);
  const [students, setStudents] = useState<StudentOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');

  const [credentialsNotice, setCredentialsNotice] = useState('');

  // Create Parent Modal
  const [showCreate, setShowCreate] = useState(false);
  const [saving, setSaving] = useState(false);
  const [createError, setCreateError] = useState('');
  const [form, setForm] = useState({
    fullName: '',
    relationType: 'Father' as 'Father' | 'Mother' | 'Guardian',
    mobile: '',
    email: '',
    occupation: '',
    address: '',
    password: '',
    studentIds: [] as number[],
  });

  // Manage Children Modal
  const [detail, setDetail] = useState<ParentDetailData | null>(null);
  const [linkStudentId, setLinkStudentId] = useState('');
  const [linkRelation, setLinkRelation] = useState<'Father' | 'Mother' | 'Guardian'>('Father');

  usePageMeta('Parents & Multiple Children — TZP IMS');

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [pRes, sRes] = await Promise.all([
        apiRequest<{ parents: ParentRow[] }>(`/ims/parents${search ? `?q=${encodeURIComponent(search)}` : ''}`),
        apiRequest<{ students: StudentOption[] }>('/ims/students'),
      ]);
      setParents(pRes.data.parents);
      setStudents(sRes.data.students);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load parents');
    } finally {
      setLoading(false);
    }
  }, [search]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const openParentDetail = async (id: number) => {
    try {
      const res = await apiRequest<ParentDetailData>(`/ims/parents/${id}`);
      setDetail(res.data);
      setLinkRelation(res.data.parent.relation_type);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load parent details');
    }
  };

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setCreateError('');
    setError('');
    setCredentialsNotice('');
    try {
      const res = await apiRequest<{
        parentCode: string;
        username: string;
        temporaryPassword: string;
      }>('/ims/parents', {
        method: 'POST',
        body: JSON.stringify(form),
      });
      setShowCreate(false);
      setCredentialsNotice(
        `Parent ${res.data.parentCode} created! Username: ${res.data.username} | Password: ${res.data.temporaryPassword}`
      );
      setForm({
        fullName: '',
        relationType: 'Father',
        mobile: '',
        email: '',
        occupation: '',
        address: '',
        password: '',
        studentIds: [],
      });
      await loadData();
    } catch (err) {
      setCreateError(formatApiError(err, 'Failed to create parent'));
    } finally {
      setSaving(false);
    }
  };

  const handleResetPassword = async (p: ParentRow) => {
    try {
      const res = await apiRequest<{ temporaryPassword: string }>(
        `/ims/parents/${p.id}/reset-password`,
        { method: 'POST' }
      );
      setCredentialsNotice(
        `Password reset for ${p.full_name} (@${p.username}) | New Temporary Password: ${res.data.temporaryPassword}`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to reset password');
    }
  };

  const toggleActive = async (p: ParentRow) => {
    try {
      await apiRequest(`/ims/parents/${p.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive: p.is_active !== 1 }),
      });
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update status');
    }
  };

  const handleLinkChild = async () => {
    if (!detail || !linkStudentId) return;
    setError('');
    try {
      await apiRequest(`/ims/parents/${detail.parent.id}/link-student`, {
        method: 'POST',
        body: JSON.stringify({
          studentId: Number(linkStudentId),
          relationship: linkRelation,
          isPrimaryGuardian: true,
        }),
      });
      setLinkStudentId('');
      await openParentDetail(detail.parent.id);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to link student');
    }
  };

  const handleUnlinkChild = async (studentDbId: number) => {
    if (!detail) return;
    try {
      await apiRequest(`/ims/parents/${detail.parent.id}/unlink-student`, {
        method: 'POST',
        body: JSON.stringify({ studentId: studentDbId }),
      });
      await openParentDetail(detail.parent.id);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to unlink student');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-extrabold text-[#101C3A]">Parent Management</h1>
          <p className="text-sm text-slate-600">
            Create parent accounts with auto-generated credentials and link multiple children per parent.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowCreate(true)}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#F47721] hover:bg-[#D94506] px-4 py-2.5 text-xs font-extrabold text-white shadow-sm cursor-pointer"
        >
          <Plus className="h-4 w-4" />
          Create Parent Account
        </button>
      </div>

      {error && <ErrorBanner message={error} />}
      {credentialsNotice && (
        <div className="rounded-xl border border-[#FFC928] bg-[#FFF8EB] px-4 py-3 text-xs font-bold text-[#101C3A]">
          {credentialsNotice}
        </div>
      )}

      <div className="relative rounded-2xl border border-slate-200 bg-white p-3">
        <Search className="pointer-events-none absolute left-6 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search parents by name, TZP-PAR code, username, or mobile..."
          className="w-full rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-3 py-2 text-sm"
        />
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
        {loading ? (
          <div className="p-8">
            <LoadingState message="Loading parent accounts..." />
          </div>
        ) : parents.length === 0 ? (
          <p className="p-10 text-center text-sm text-slate-500">No parent accounts found.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3">Parent</th>
                  <th className="px-4 py-3">Mobile</th>
                  <th className="px-4 py-3">Linked Children</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {parents.map((p) => (
                  <tr key={p.id}>
                    <td className="px-4 py-3">
                      <p className="font-bold text-[#101C3A]">{p.full_name} ({p.relation_type})</p>
                      <p className="font-mono text-xs text-slate-500">{p.parent_code} • @{p.username}</p>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">{p.mobile}</td>
                    <td className="px-4 py-3 text-xs">
                      <span className="inline-block rounded-full bg-[#101C3A] px-2 py-0.5 text-[10px] font-bold text-[#FFC928] mr-2">
                        {p.linked_children_count} child(ren)
                      </span>
                      <span className="text-slate-600">{p.linked_children_summary || 'None'}</span>
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                          p.is_active === 1
                            ? 'bg-[#16A36A]/15 text-[#16A36A]'
                            : 'bg-slate-200 text-slate-600'
                        }`}
                      >
                        {p.is_active === 1 ? 'Active' : 'Inactive'}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => void openParentDetail(p.id)}
                          className="inline-flex items-center gap-1 rounded-lg bg-[#101C3A] px-2.5 py-1.5 text-xs font-bold text-white cursor-pointer"
                        >
                          <Users className="h-3.5 w-3.5 text-[#FFC928]" />
                          Children
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleResetPassword(p)}
                          title="Reset Password"
                          className="rounded-lg border border-slate-200 p-1.5 text-[#101C3A] hover:border-[#F47721] cursor-pointer"
                        >
                          <KeyRound className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void toggleActive(p)}
                          title={p.is_active === 1 ? 'Deactivate' : 'Activate'}
                          className="rounded-lg border border-slate-200 p-1.5 cursor-pointer"
                        >
                          {p.is_active === 1 ? (
                            <UserX className="h-4 w-4 text-amber-600" />
                          ) : (
                            <UserCheck className="h-4 w-4 text-[#16A36A]" />
                          )}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Create Parent Modal */}
      {showCreate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-extrabold text-[#101C3A]">Create Parent Account</h2>
              <button type="button" onClick={() => setShowCreate(false)}>
                <X className="h-5 w-5 text-slate-400" />
              </button>
            </div>
            <form onSubmit={handleCreate} className="space-y-3">
              {createError && <ErrorBanner message={createError} />}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-[#101C3A] mb-1">Parent Name *</label>
                  <input
                    required
                    value={form.fullName}
                    onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#101C3A] mb-1">Relation *</label>
                  <select
                    value={form.relationType}
                    onChange={(e) =>
                      setForm({ ...form, relationType: e.target.value as 'Father' | 'Mother' | 'Guardian' })
                    }
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  >
                    <option value="Father">Father</option>
                    <option value="Mother">Mother</option>
                    <option value="Guardian">Guardian</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-[#101C3A] mb-1">Mobile *</label>
                  <input
                    type="tel"
                    required
                    pattern="[0-9+\-\s]{7,20}"
                    title="Enter a valid 7 to 20 digit mobile number"
                    value={form.mobile}
                    onChange={(e) => setForm({ ...form, mobile: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#101C3A] mb-1">Email</label>
                  <input
                    type="email"
                    value={form.email}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-bold text-[#101C3A] mb-1">
                  Password (Optional — leave blank to auto-generate)
                </label>
                <input
                  type="password"
                  value={form.password}
                  placeholder="Min 8 chars, letters + numbers"
                  onChange={(e) => setForm({ ...form, password: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-[#101C3A] mb-1">
                  Link Children (Select one or more)
                </label>
                <div className="max-h-40 overflow-y-auto rounded-xl border border-slate-200 p-2 space-y-1">
                  {students.map((s) => {
                    const checked = form.studentIds.includes(s.id);
                    return (
                      <label key={s.id} className="flex items-center gap-2 text-xs px-2 py-1 hover:bg-slate-50 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setForm({
                              ...form,
                              studentIds: checked
                                ? form.studentIds.filter((x) => x !== s.id)
                                : [...form.studentIds, s.id],
                            })
                          }
                          className="accent-[#F47721]"
                        />
                        <span className="font-bold text-[#101C3A]">{s.full_name}</span>
                        <span className="font-mono text-slate-500">({s.student_id})</span>
                      </label>
                    );
                  })}
                </div>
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
                  disabled={saving}
                  className="rounded-xl bg-[#F47721] px-5 py-2 text-xs font-extrabold text-white cursor-pointer"
                >
                  {saving ? 'Generating...' : 'Create & Generate Credentials'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Manage Linked Children & History Modal */}
      {detail && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-2xl max-h-[88vh] flex flex-col rounded-2xl bg-white shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <div>
                <h2 className="text-lg font-extrabold text-[#101C3A]">
                  Linked Children — {detail.parent.full_name}
                </h2>
                <p className="font-mono text-xs text-slate-500">
                  {detail.parent.parent_code} • @{detail.parent.username}
                </p>
              </div>
              <button type="button" onClick={() => setDetail(null)}>
                <X className="h-5 w-5 text-slate-400" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-5 text-xs">
              <div className="rounded-xl border border-slate-200 p-4 space-y-3">
                <h3 className="text-sm font-extrabold text-[#101C3A]">Link Another Child</h3>
                <div className="flex flex-col sm:flex-row gap-2">
                  <select
                    value={linkStudentId}
                    onChange={(e) => setLinkStudentId(e.target.value)}
                    className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-xs"
                  >
                    <option value="">Select Student</option>
                    {students.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.full_name} ({s.student_id})
                      </option>
                    ))}
                  </select>
                  <select
                    value={linkRelation}
                    onChange={(e) =>
                      setLinkRelation(e.target.value as 'Father' | 'Mother' | 'Guardian')
                    }
                    className="rounded-xl border border-slate-300 px-3 py-2 text-xs"
                  >
                    <option value="Father">Father</option>
                    <option value="Mother">Mother</option>
                    <option value="Guardian">Guardian</option>
                  </select>
                  <button
                    type="button"
                    onClick={() => void handleLinkChild()}
                    className="inline-flex items-center justify-center gap-1 rounded-xl bg-[#F47721] px-4 py-2 font-extrabold text-white cursor-pointer"
                  >
                    <Link2 className="h-3.5 w-3.5" />
                    Link
                  </button>
                </div>
              </div>

              <div>
                <h3 className="text-sm font-extrabold text-[#101C3A] mb-2">
                  Active Linked Children ({detail.children.length})
                </h3>
                {detail.children.length === 0 ? (
                  <p className="text-slate-500">No children linked yet.</p>
                ) : (
                  <div className="space-y-2">
                    {detail.children.map((c) => (
                      <div
                        key={c.link_id}
                        className="flex items-center justify-between rounded-xl border border-slate-200 p-3"
                      >
                        <div>
                          <p className="font-bold text-[#101C3A]">
                            {c.full_name} ({c.student_id})
                          </p>
                          <p className="text-slate-500">
                            Relationship: {c.relationship} • Mobile: {c.mobile}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => void handleUnlinkChild(c.student_db_id)}
                          className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-2.5 py-1 font-bold text-[#DC3545] hover:bg-red-50 cursor-pointer"
                        >
                          <Unlink className="h-3.5 w-3.5" />
                          Unlink
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <h3 className="text-sm font-extrabold text-[#101C3A] mb-2">
                  Relationship Audit History
                </h3>
                <div className="space-y-1.5">
                  {detail.history.map((h) => (
                    <div key={h.id} className="rounded-lg bg-slate-50 px-3 py-2 flex justify-between">
                      <span>
                        <span className="font-bold uppercase">{h.action}</span> — {h.student_name} (
                        {h.student_code}) as {h.relationship}
                      </span>
                      <span className="text-slate-400">
                        {new Date(h.created_at).toLocaleDateString()}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
