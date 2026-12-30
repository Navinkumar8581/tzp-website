import { FormEvent, useCallback, useEffect, useState } from 'react';
import { BookOpen, Edit3, Plus, X } from 'lucide-react';
import { apiRequest } from '../../services/apiClient';
import { ErrorBanner, LoadingState } from '../../components/common/StateViews';
import { usePageMeta } from '../../hooks/usePageMeta';

interface ImsCourse {
  id: number;
  code: string;
  name: string;
  category: 'academic_coaching' | 'computer_course' | 'professional_training';
  duration: string | null;
  description: string | null;
  default_fee_amount: string;
  admission_fee_amount: string;
  is_active: number;
  active_batches_count: number;
  active_students_count: number;
}

interface ImsSubject {
  id: number;
  course_id: number | null;
  course_name: string | null;
  name: string;
  code: string | null;
}

const CAT_LABELS: Record<string, string> = {
  academic_coaching: 'Academic Coaching',
  computer_course: 'Computer Course',
  professional_training: 'Professional Training',
};

export function ImsCoursesPage() {
  const [courses, setCourses] = useState<ImsCourse[]>([]);
  const [subjects, setSubjects] = useState<ImsSubject[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [catFilter, setCatFilter] = useState('');

  // Course modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<ImsCourse | null>(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    code: '',
    name: '',
    category: 'academic_coaching' as ImsCourse['category'],
    duration: '',
    description: '',
    defaultFeeAmount: '0',
    admissionFeeAmount: '0',
    isActive: true,
  });

  // Subject modal
  const [subjModal, setSubjModal] = useState(false);
  const [subjForm, setSubjForm] = useState({ courseId: '', name: '', code: '' });

  usePageMeta('Courses & Subjects — TZP IMS');

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [cRes, sRes] = await Promise.all([
        apiRequest<{ courses: ImsCourse[] }>(`/ims/courses${catFilter ? `?category=${catFilter}` : ''}`),
        apiRequest<{ subjects: ImsSubject[] }>('/ims/subjects'),
      ]);
      setCourses(cRes.data.courses);
      setSubjects(sRes.data.subjects);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load courses');
    } finally {
      setLoading(false);
    }
  }, [catFilter]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const openCreate = () => {
    setEditing(null);
    setForm({
      code: '',
      name: '',
      category: 'academic_coaching',
      duration: '',
      description: '',
      defaultFeeAmount: '0',
      admissionFeeAmount: '0',
      isActive: true,
    });
    setModalOpen(true);
  };

  const openEdit = (c: ImsCourse) => {
    setEditing(c);
    setForm({
      code: c.code,
      name: c.name,
      category: c.category,
      duration: c.duration ?? '',
      description: c.description ?? '',
      defaultFeeAmount: String(c.default_fee_amount),
      admissionFeeAmount: String(c.admission_fee_amount),
      isActive: c.is_active === 1,
    });
    setModalOpen(true);
  };

  const handleSaveCourse = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      const payload = {
        code: form.code.trim() || undefined,
        name: form.name.trim(),
        category: form.category,
        duration: form.duration.trim() || null,
        description: form.description.trim() || null,
        defaultFeeAmount: Number(form.defaultFeeAmount) || 0,
        admissionFeeAmount: Number(form.admissionFeeAmount) || 0,
        isActive: form.isActive,
      };
      if (editing) {
        await apiRequest(`/ims/courses/${editing.id}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
      } else {
        await apiRequest('/ims/courses', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
      }
      setModalOpen(false);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save course');
    } finally {
      setSaving(false);
    }
  };

  const toggleCourseStatus = async (c: ImsCourse) => {
    try {
      await apiRequest(`/ims/courses/${c.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive: c.is_active !== 1 }),
      });
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update course status');
    }
  };

  const handleSaveSubject = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      await apiRequest('/ims/subjects', {
        method: 'POST',
        body: JSON.stringify({
          courseId: subjForm.courseId ? Number(subjForm.courseId) : null,
          name: subjForm.name.trim(),
          code: subjForm.code.trim() || null,
        }),
      });
      setSubjModal(false);
      setSubjForm({ courseId: '', name: '', code: '' });
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add subject');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-extrabold text-[#101C3A]">Courses &amp; Subjects</h1>
          <p className="text-sm text-slate-600">
            Manage coaching classes, computer courses, fees, durations, and subjects.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setSubjModal(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-extrabold text-[#101C3A] hover:bg-slate-50 cursor-pointer"
          >
            <BookOpen className="h-4 w-4 text-[#F47721]" />
            Add Subject
          </button>
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#F47721] hover:bg-[#D94506] px-4 py-2.5 text-xs font-extrabold text-white shadow-sm cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            Add Course
          </button>
        </div>
      </div>

      {error && <ErrorBanner message={error} />}

      <div className="flex flex-wrap gap-2">
        {[
          ['', 'All Categories'],
          ['academic_coaching', 'Academic Coaching'],
          ['computer_course', 'Computer Courses'],
          ['professional_training', 'Professional Training'],
        ].map(([val, label]) => (
          <button
            key={val}
            type="button"
            onClick={() => setCatFilter(val)}
            className={`rounded-xl px-3.5 py-2 text-xs font-bold cursor-pointer transition-colors ${
              catFilter === val
                ? 'bg-[#101C3A] text-[#FFC928]'
                : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {loading ? (
        <LoadingState message="Loading courses..." />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {courses.map((c) => (
            <div
              key={c.id}
              className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs flex flex-col justify-between"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <span className="font-mono text-[11px] font-bold text-[#F47721]">{c.code}</span>
                  <button
                    type="button"
                    onClick={() => void toggleCourseStatus(c)}
                    className={`rounded-full px-2.5 py-0.5 text-[10px] font-extrabold uppercase cursor-pointer ${
                      c.is_active === 1
                        ? 'bg-[#16A36A]/15 text-[#16A36A]'
                        : 'bg-slate-200 text-slate-600'
                    }`}
                  >
                    {c.is_active === 1 ? 'Active' : 'Inactive'}
                  </button>
                </div>
                <h2 className="mt-1.5 text-base font-extrabold text-[#101C3A]">{c.name}</h2>
                <p className="text-xs font-semibold text-slate-500">
                  {CAT_LABELS[c.category] ?? c.category} • {c.duration || 'Flexible'}
                </p>
                {c.description && (
                  <p className="mt-2 text-xs text-slate-600 line-clamp-2">{c.description}</p>
                )}
              </div>

              <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
                <div>
                  <span className="font-bold text-[#101C3A]">
                    ₹{Number(c.default_fee_amount).toLocaleString('en-IN')}
                  </span>
                  <span className="text-slate-500"> • {c.active_batches_count} batches</span>
                </div>
                <button
                  type="button"
                  onClick={() => openEdit(c)}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 font-bold text-[#101C3A] hover:border-[#F47721] cursor-pointer"
                >
                  <Edit3 className="h-3.5 w-3.5" />
                  Edit
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Subjects List */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <h2 className="text-base font-extrabold text-[#101C3A] mb-3">
          Configured Subjects ({subjects.length})
        </h2>
        {subjects.length === 0 ? (
          <p className="text-xs text-slate-500">No subjects added yet. Click "Add Subject" above.</p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {subjects.map((s) => (
              <span
                key={s.id}
                className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-bold text-[#101C3A]"
              >
                {s.name}
                {s.course_name && <span className="text-slate-500 font-normal"> ({s.course_name})</span>}
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Course Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-extrabold text-[#101C3A]">
                {editing ? 'Edit Course' : 'Add New Course'}
              </h2>
              <button type="button" onClick={() => setModalOpen(false)}>
                <X className="h-5 w-5 text-slate-400" />
              </button>
            </div>
            <form onSubmit={handleSaveCourse} className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-[#101C3A] mb-1">Course Name *</label>
                  <input
                    required
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#101C3A] mb-1">Category *</label>
                  <select
                    value={form.category}
                    onChange={(e) =>
                      setForm({ ...form, category: e.target.value as ImsCourse['category'] })
                    }
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  >
                    <option value="academic_coaching">Academic Coaching</option>
                    <option value="computer_course">Computer Course</option>
                    <option value="professional_training">Professional Training</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold text-[#101C3A] mb-1">Duration</label>
                  <input
                    value={form.duration}
                    onChange={(e) => setForm({ ...form, duration: e.target.value })}
                    placeholder="e.g. 6 Months"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#101C3A] mb-1">Course Fee (₹)</label>
                  <input
                    type="number"
                    min="0"
                    value={form.defaultFeeAmount}
                    onChange={(e) => setForm({ ...form, defaultFeeAmount: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#101C3A] mb-1">Admission Fee (₹)</label>
                  <input
                    type="number"
                    min="0"
                    value={form.admissionFeeAmount}
                    onChange={(e) => setForm({ ...form, admissionFeeAmount: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-bold text-[#101C3A] mb-1">Description</label>
                <textarea
                  rows={2}
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-600"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-xl bg-[#F47721] px-5 py-2 text-xs font-extrabold text-white cursor-pointer"
                >
                  {saving ? 'Saving...' : 'Save Course'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Subject Modal */}
      {subjModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-extrabold text-[#101C3A]">Add Subject</h2>
              <button type="button" onClick={() => setSubjModal(false)}>
                <X className="h-5 w-5 text-slate-400" />
              </button>
            </div>
            <form onSubmit={handleSaveSubject} className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-[#101C3A] mb-1">Course (Optional)</label>
                <select
                  value={subjForm.courseId}
                  onChange={(e) => setSubjForm({ ...subjForm, courseId: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value="">General / All Courses</option>
                  {courses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-[#101C3A] mb-1">Subject Name *</label>
                <input
                  required
                  value={subjForm.name}
                  onChange={(e) => setSubjForm({ ...subjForm, name: e.target.value })}
                  placeholder="e.g. Mathematics, MS Excel, TallyPrime"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setSubjModal(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-600"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-xl bg-[#F47721] px-5 py-2 text-xs font-extrabold text-white cursor-pointer"
                >
                  {saving ? 'Adding...' : 'Add Subject'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
