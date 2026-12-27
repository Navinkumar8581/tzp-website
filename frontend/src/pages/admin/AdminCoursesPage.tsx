import { useEffect, useState } from 'react';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { apiRequest } from '../../services/apiClient';
import type { ComputerCourse } from '../../types';
import { ErrorBanner, LoadingState, SuccessBanner } from '../../components/common/StateViews';
import { usePageMeta } from '../../hooks/usePageMeta';

const EMPTY_FORM = {
  title: '',
  slug: '',
  category: 'Computer Technology',
  short_description: '',
  detailed_description: '',
  duration: '',
  eligibility: '',
  fee_display: '',
  fee_visible: false,
  syllabusText: '',
  highlightsText: '',
  display_order: 0,
  status: 'published' as 'draft' | 'published',
  is_featured: false,
};

export function AdminCoursesPage() {
  const [courses, setCourses] = useState<ComputerCourse[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [editingId, setEditingId] = useState<number | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);

  usePageMeta('Manage Computer Courses');

  const loadCourses = async () => {
    setLoading(true);
    try {
      const res = await apiRequest<ComputerCourse[]>('/admin/computer-courses');
      setCourses(res.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load courses');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadCourses();
  }, []);

  const openCreate = () => {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setShowForm(true);
    setError('');
    setSuccess('');
  };

  const openEdit = (c: ComputerCourse) => {
    setEditingId(c.id);
    setForm({
      title: c.title,
      slug: c.slug,
      category: c.category,
      short_description: c.short_description,
      detailed_description: c.detailed_description,
      duration: c.duration || '',
      eligibility: c.eligibility || '',
      fee_display: c.fee_display || '',
      fee_visible: c.fee_visible,
      syllabusText: (c.syllabus || []).join('\n'),
      highlightsText: (c.highlights || []).join('\n'),
      display_order: c.display_order,
      status: c.status || 'published',
      is_featured: c.is_featured,
    });
    setShowForm(true);
    setError('');
    setSuccess('');
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    const payload = {
      title: form.title,
      slug: form.slug || undefined,
      category: form.category,
      short_description: form.short_description,
      detailed_description: form.detailed_description,
      duration: form.duration || null,
      eligibility: form.eligibility || null,
      fee_display: form.fee_display || null,
      fee_visible: form.fee_visible,
      syllabus: form.syllabusText.split('\n').map((s) => s.trim()).filter(Boolean),
      highlights: form.highlightsText.split('\n').map((s) => s.trim()).filter(Boolean),
      display_order: Number(form.display_order) || 0,
      status: form.status,
      is_featured: form.is_featured,
    };

    try {
      if (editingId) {
        await apiRequest(`/admin/computer-courses/${editingId}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        setSuccess('Course सफलतापूर्वक अपडेट हो गया।');
      } else {
        await apiRequest('/admin/computer-courses', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        setSuccess('नया Course जोड़ दिया गया।');
      }
      setShowForm(false);
      await loadCourses();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Save failed');
    }
  };

  const handleDelete = async (id: number, title: string) => {
    if (!window.confirm(`क्या आप "${title}" को हटाना चाहते हैं?`)) return;
    try {
      await apiRequest(`/admin/computer-courses/${id}`, { method: 'DELETE' });
      setSuccess('Course हटाया गया।');
      await loadCourses();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Delete failed');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-[#171717]">Computer Courses</h1>
          <p className="text-sm text-slate-600">फीस तभी सार्वजनिक दिखेगी जब आप स्पष्ट रूप से दर्ज करके checkbox चालू करेंगे।</p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-2 rounded-xl bg-[#F4510B] px-4 py-2.5 text-sm font-bold text-white hover:bg-[#D94506]"
        >
          <Plus className="h-4 w-4" />
          Add Course
        </button>
      </div>

      {error && <ErrorBanner message={error} />}
      {success && <SuccessBanner message={success} />}

      {showForm && (
        <form
          onSubmit={(e) => void handleSave(e)}
          className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4 shadow-sm"
        >
          <h2 className="text-lg font-extrabold text-[#171717]">
            {editingId ? 'Edit Course' : 'Add Computer Course'}
          </h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-bold mb-1">Course Title *</label>
              <input
                required
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">Category *</label>
              <input
                required
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">Duration (Optional)</label>
              <input
                value={form.duration}
                onChange={(e) => setForm({ ...form, duration: e.target.value })}
                placeholder="उदाहरण: 6 Months"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">Eligibility (Optional)</label>
              <input
                value={form.eligibility}
                onChange={(e) => setForm({ ...form, eligibility: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">Fee Display (Optional)</label>
              <input
                value={form.fee_display}
                onChange={(e) => setForm({ ...form, fee_display: e.target.value })}
                placeholder="केवल तभी दिखता है जब Fee Visible चालू हो"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div className="flex items-end gap-5 pb-2">
              <label className="flex items-center gap-2 text-sm font-semibold">
                <input
                  type="checkbox"
                  checked={form.fee_visible}
                  onChange={(e) => setForm({ ...form, fee_visible: e.target.checked })}
                />
                Show Fee Publicly
              </label>
              <label className="flex items-center gap-2 text-sm font-semibold">
                <input
                  type="checkbox"
                  checked={form.is_featured}
                  onChange={(e) => setForm({ ...form, is_featured: e.target.checked })}
                />
                Featured on Home
              </label>
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-bold mb-1">Short Description *</label>
              <textarea
                required
                rows={2}
                value={form.short_description}
                onChange={(e) => setForm({ ...form, short_description: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-bold mb-1">Detailed Description *</label>
              <textarea
                required
                rows={3}
                value={form.detailed_description}
                onChange={(e) => setForm({ ...form, detailed_description: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">Syllabus (एक लाइन = एक मॉड्यूल)</label>
              <textarea
                rows={4}
                value={form.syllabusText}
                onChange={(e) => setForm({ ...form, syllabusText: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">Highlights (एक लाइन = एक पॉइंट)</label>
              <textarea
                rows={4}
                value={form.highlightsText}
                onChange={(e) => setForm({ ...form, highlightsText: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">Display Order</label>
              <input
                type="number"
                value={form.display_order}
                onChange={(e) => setForm({ ...form, display_order: Number(e.target.value) })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">Status</label>
              <select
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value as 'draft' | 'published' })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
              >
                <option value="published">Published</option>
                <option value="draft">Draft</option>
              </select>
            </div>
          </div>
          <div className="flex gap-3 pt-2">
            <button
              type="submit"
              className="rounded-xl bg-[#171717] px-5 py-2.5 text-sm font-bold text-white"
            >
              Save Course
            </button>
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="rounded-xl border border-slate-300 px-5 py-2.5 text-sm font-semibold"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {loading ? (
        <LoadingState />
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Order</th>
                <th className="px-4 py-3">Title</th>
                <th className="px-4 py-3">Category</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {courses.map((c) => (
                <tr key={c.id}>
                  <td className="px-4 py-3 font-mono text-xs">{c.display_order}</td>
                  <td className="px-4 py-3 font-bold text-[#171717]">{c.title}</td>
                  <td className="px-4 py-3 text-slate-600">{c.category}</td>
                  <td className="px-4 py-3">
                    <span
                      className={`rounded-full px-2.5 py-1 text-xs font-bold ${
                        c.status === 'published'
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-slate-200 text-slate-700'
                      }`}
                    >
                      {c.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right space-x-2">
                    <button
                      type="button"
                      onClick={() => openEdit(c)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold hover:bg-slate-50"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDelete(c.id, c.title)}
                      className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-2.5 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Delete
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
