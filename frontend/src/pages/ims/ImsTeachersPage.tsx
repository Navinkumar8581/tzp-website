import { FormEvent, useCallback, useEffect, useState } from 'react';
import { Camera, KeyRound, Plus, Search, UserCheck, UserX, X } from 'lucide-react';
import { apiRequest, formatApiError } from '../../services/apiClient';
import { ErrorBanner, LoadingState } from '../../components/common/StateViews';
import { usePageMeta } from '../../hooks/usePageMeta';

interface TeacherRow {
  id: number;
  user_id: number;
  teacher_code: string;
  username: string;
  full_name: string;
  phone: string;
  email: string | null;
  photo_url: string | null;
  qualification: string | null;
  specialization: string | null;
  is_active: number;
  assigned_courses: string | null;
  assigned_subjects: string | null;
  assigned_batches_count: number;
}

export function ImsTeachersPage() {
  const [teachers, setTeachers] = useState<TeacherRow[]>([]);
  const [courses, setCourses] = useState<Array<{ id: number; name: string }>>([]);
  const [subjects, setSubjects] = useState<Array<{ id: number; name: string }>>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');

  const [showCreate, setShowCreate] = useState(false);
  const [saving, setSaving] = useState(false);
  const [createError, setCreateError] = useState('');
  const [form, setForm] = useState({
    fullName: '',
    phone: '',
    email: '',
    password: '',
    qualification: '',
    specialization: '',
    courseIds: [] as number[],
    subjectIds: [] as number[],
  });

  const [resetTarget, setResetTarget] = useState<TeacherRow | null>(null);
  const [newPassword, setNewPassword] = useState('');

  usePageMeta('Teachers — TZP IMS');

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [tRes, cRes, sRes] = await Promise.all([
        apiRequest<{ teachers: TeacherRow[] }>(`/ims/teachers${search ? `?q=${encodeURIComponent(search)}` : ''}`),
        apiRequest<{ courses: Array<{ id: number; name: string }> }>('/ims/courses?active=true'),
        apiRequest<{ subjects: Array<{ id: number; name: string }> }>('/ims/subjects'),
      ]);
      setTeachers(tRes.data.teachers);
      setCourses(cRes.data.courses);
      setSubjects(sRes.data.subjects);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load teachers');
    } finally {
      setLoading(false);
    }
  }, [search]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setCreateError('');
    setError('');
    try {
      await apiRequest('/ims/teachers', {
        method: 'POST',
        body: JSON.stringify(form),
      });
      setShowCreate(false);
      setForm({
        fullName: '',
        phone: '',
        email: '',
        password: '',
        qualification: '',
        specialization: '',
        courseIds: [],
        subjectIds: [],
      });
      await loadData();
    } catch (err) {
      setCreateError(formatApiError(err, 'Failed to create teacher'));
    } finally {
      setSaving(false);
    }
  };

  const toggleStatus = async (t: TeacherRow) => {
    try {
      await apiRequest(`/ims/teachers/${t.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive: t.is_active !== 1 }),
      });
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update teacher');
    }
  };

  const handlePhotoUpload = async (teacherId: number, file: File) => {
    const fd = new FormData();
    fd.append('photo', file);
    try {
      await apiRequest(`/ims/teachers/${teacherId}/photo`, {
        method: 'POST',
        body: fd,
      });
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to upload photo');
    }
  };

  const handleResetPassword = async (e: FormEvent) => {
    e.preventDefault();
    if (!resetTarget) return;
    try {
      await apiRequest(`/ims/teachers/${resetTarget.id}/reset-password`, {
        method: 'POST',
        body: JSON.stringify({ newPassword, mustChangePassword: true }),
      });
      setResetTarget(null);
      setNewPassword('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to reset password');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-extrabold text-[#101C3A]">Teacher Management</h1>
          <p className="text-sm text-slate-600">
            Manage faculty profiles, qualifications, course/subject/batch assignments, and login access.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowCreate(true)}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#F47721] hover:bg-[#D94506] px-4 py-2.5 text-xs font-extrabold text-white shadow-sm cursor-pointer"
        >
          <Plus className="h-4 w-4" />
          Add Teacher
        </button>
      </div>

      {error && <ErrorBanner message={error} />}

      <div className="relative rounded-2xl border border-slate-200 bg-white p-3">
        <Search className="pointer-events-none absolute left-6 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search teachers by name, TZP-TCH code, or mobile..."
          className="w-full rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-3 py-2 text-sm focus:border-[#F47721] focus:bg-white focus:outline-none"
        />
      </div>

      {loading ? (
        <LoadingState message="Loading teachers..." />
      ) : teachers.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
          No teachers found.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {teachers.map((t) => (
            <div key={t.id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <label className="relative cursor-pointer group">
                    {t.photo_url ? (
                      <img
                        src={t.photo_url}
                        alt={t.full_name}
                        className="h-12 w-12 rounded-xl object-cover border border-slate-200"
                      />
                    ) : (
                      <div className="h-12 w-12 rounded-xl bg-[#101C3A] text-[#FFC928] flex items-center justify-center font-extrabold">
                        {t.full_name.slice(0, 2).toUpperCase()}
                      </div>
                    )}
                    <span className="absolute -bottom-1 -right-1 rounded-full bg-[#F47721] p-1 text-white shadow">
                      <Camera className="h-3 w-3" />
                    </span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) void handlePhotoUpload(t.id, f);
                      }}
                    />
                  </label>
                  <div>
                    <span className="font-mono text-[11px] font-bold text-[#F47721]">
                      {t.teacher_code}
                    </span>
                    <h2 className="text-base font-extrabold text-[#101C3A]">{t.full_name}</h2>
                    <p className="text-xs text-slate-500">
                      @{t.username} • {t.phone}
                    </p>
                  </div>
                </div>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[10px] font-extrabold uppercase ${
                    t.is_active === 1
                      ? 'bg-[#16A36A]/15 text-[#16A36A]'
                      : 'bg-slate-200 text-slate-600'
                  }`}
                >
                  {t.is_active === 1 ? 'Active' : 'Inactive'}
                </span>
              </div>

              <div className="text-xs text-slate-600 space-y-1">
                <p>
                  <span className="font-bold text-[#101C3A]">Qualification:</span>{' '}
                  {t.qualification || '—'}
                </p>
                <p>
                  <span className="font-bold text-[#101C3A]">Courses:</span>{' '}
                  {t.assigned_courses || 'None'}
                </p>
                <p>
                  <span className="font-bold text-[#101C3A]">Subjects:</span>{' '}
                  {t.assigned_subjects || 'None'} •{' '}
                  <span className="font-bold text-[#101C3A]">{t.assigned_batches_count}</span> batches
                </p>
              </div>

              <div className="pt-3 border-t border-slate-100 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setResetTarget(t)}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-bold text-[#101C3A] hover:border-[#F47721] cursor-pointer"
                >
                  <KeyRound className="h-3.5 w-3.5" />
                  Reset Password
                </button>
                <button
                  type="button"
                  onClick={() => void toggleStatus(t)}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-bold text-[#101C3A] cursor-pointer"
                >
                  {t.is_active === 1 ? (
                    <>
                      <UserX className="h-3.5 w-3.5 text-amber-600" />
                      Deactivate
                    </>
                  ) : (
                    <>
                      <UserCheck className="h-3.5 w-3.5 text-[#16A36A]" />
                      Activate
                    </>
                  )}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Create Teacher Modal */}
      {showCreate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-extrabold text-[#101C3A]">Add Teacher</h2>
              <button type="button" onClick={() => setShowCreate(false)}>
                <X className="h-5 w-5 text-slate-400" />
              </button>
            </div>
            <form onSubmit={handleCreate} className="space-y-3">
              {createError && <ErrorBanner message={createError} />}
              <div>
                <label className="block text-xs font-bold text-[#101C3A] mb-1">Full Name *</label>
                <input
                  required
                  value={form.fullName}
                  onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-[#101C3A] mb-1">Mobile *</label>
                  <input
                    required
                    value={form.phone}
                    onChange={(e) => setForm({ ...form, phone: e.target.value })}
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
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-[#101C3A] mb-1">Qualification</label>
                  <input
                    value={form.qualification}
                    onChange={(e) => setForm({ ...form, qualification: e.target.value })}
                    placeholder="e.g. M.Sc. Maths, BCA"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#101C3A] mb-1">Initial Password *</label>
                  <input
                    type="password"
                    required
                    value={form.password}
                    onChange={(e) => setForm({ ...form, password: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-bold text-[#101C3A] mb-1">Assign Courses</label>
                <div className="flex flex-wrap gap-1.5">
                  {courses.map((c) => {
                    const checked = form.courseIds.includes(c.id);
                    return (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() =>
                          setForm({
                            ...form,
                            courseIds: checked
                              ? form.courseIds.filter((x) => x !== c.id)
                              : [...form.courseIds, c.id],
                          })
                        }
                        className={`rounded-lg px-2.5 py-1 text-xs font-bold cursor-pointer ${
                          checked ? 'bg-[#101C3A] text-[#FFC928]' : 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        {c.name}
                      </button>
                    );
                  })}
                </div>
              </div>
              {subjects.length > 0 && (
                <div>
                  <label className="block text-xs font-bold text-[#101C3A] mb-1">Assign Subjects</label>
                  <div className="flex flex-wrap gap-1.5">
                    {subjects.map((s) => {
                      const checked = form.subjectIds.includes(s.id);
                      return (
                        <button
                          key={s.id}
                          type="button"
                          onClick={() =>
                            setForm({
                              ...form,
                              subjectIds: checked
                                ? form.subjectIds.filter((x) => x !== s.id)
                                : [...form.subjectIds, s.id],
                            })
                          }
                          className={`rounded-lg px-2.5 py-1 text-xs font-bold cursor-pointer ${
                            checked ? 'bg-[#F47721] text-white' : 'bg-slate-100 text-slate-700'
                          }`}
                        >
                          {s.name}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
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
                  {saving ? 'Saving...' : 'Create Teacher'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Reset Password Modal */}
      {resetTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
            <h3 className="text-base font-extrabold text-[#101C3A]">
              Reset Password — {resetTarget.full_name}
            </h3>
            <form onSubmit={handleResetPassword} className="mt-4 space-y-4">
              <input
                type="password"
                required
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="New password (min 8 chars, letters + numbers)"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setResetTarget(null)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-[#F47721] px-4 py-2 text-xs font-extrabold text-white cursor-pointer"
                >
                  Reset Password
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
