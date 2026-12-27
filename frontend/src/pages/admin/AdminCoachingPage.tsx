import { useEffect, useState } from 'react';
import { Pencil, Plus } from 'lucide-react';
import { apiRequest } from '../../services/apiClient';
import type { CoachingClass } from '../../types';
import { ErrorBanner, LoadingState, SuccessBanner } from '../../components/common/StateViews';
import { usePageMeta } from '../../hooks/usePageMeta';

export function AdminCoachingPage() {
  const [classes, setClasses] = useState<CoachingClass[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [editing, setEditing] = useState<CoachingClass | null>(null);
  const [creating, setCreating] = useState(false);

  const [form, setForm] = useState({
    title: '',
    track: 'foundation' as 'pre_foundation' | 'foundation' | 'olympiad' | 'other',
    class_range: '',
    boardsText: 'CBSE, Bihar Board',
    short_description: '',
    detailed_description: '',
    subjectsText: '',
    highlightsText: '',
    display_order: 1,
    status: 'published' as 'draft' | 'published',
  });

  usePageMeta('Manage Coaching Classes');

  const load = async () => {
    setLoading(true);
    try {
      const res = await apiRequest<CoachingClass[]>('/admin/coaching-classes');
      setClasses(res.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load coaching classes');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const openEdit = (cls: CoachingClass) => {
    setCreating(false);
    setEditing(cls);
    setForm({
      title: cls.title,
      track: cls.track,
      class_range: cls.class_range,
      boardsText: (cls.boards || []).join(', '),
      short_description: cls.short_description,
      detailed_description: cls.detailed_description || '',
      subjectsText: (cls.subjects || []).map((s) => (typeof s === 'string' ? s : s.name)).join('\n'),
      highlightsText: (cls.highlights || []).join('\n'),
      display_order: cls.display_order,
      status: cls.status || 'published',
    });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    const payload = {
      title: form.title,
      track: form.track,
      class_range: form.class_range,
      boards: form.boardsText.split(',').map((s) => s.trim()).filter(Boolean),
      short_description: form.short_description,
      detailed_description: form.detailed_description || null,
      subjects: form.subjectsText.split('\n').map((s) => s.trim()).filter(Boolean),
      highlights: form.highlightsText.split('\n').map((s) => s.trim()).filter(Boolean),
      display_order: Number(form.display_order) || 0,
      status: form.status,
    };

    try {
      if (editing) {
        await apiRequest(`/admin/coaching-classes/${editing.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        setSuccess('Coaching class अपडेट हो गई।');
      } else {
        await apiRequest('/admin/coaching-classes', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        setSuccess('नई Coaching class जोड़ दी गई।');
      }
      setEditing(null);
      setCreating(false);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Save failed');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-[#171717]">Coaching Classes &amp; Subjects</h1>
          <p className="text-sm text-slate-600">Pre-Foundation (1–5), Foundation (6–10), CBSE/Bihar Board व Olympiad प्रबंधन।</p>
        </div>
        <button
          type="button"
          onClick={() => {
            setEditing(null);
            setCreating(true);
            setForm({
              title: '',
              track: 'foundation',
              class_range: '',
              boardsText: 'CBSE, Bihar Board',
              short_description: '',
              detailed_description: '',
              subjectsText: 'Mathematics\nScience\nEnglish',
              highlightsText: '',
              display_order: classes.length + 1,
              status: 'published',
            });
          }}
          className="inline-flex items-center gap-2 rounded-xl bg-[#F4510B] px-4 py-2.5 text-sm font-bold text-white"
        >
          <Plus className="h-4 w-4" />
          Add Class Block
        </button>
      </div>

      {error && <ErrorBanner message={error} />}
      {success && <SuccessBanner message={success} />}

      {(editing || creating) && (
        <form onSubmit={(e) => void handleSave(e)} className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4">
          <h2 className="text-lg font-extrabold text-[#171717]">
            {editing ? 'Edit Coaching Class' : 'Add Coaching Class'}
          </h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-bold mb-1">Title *</label>
              <input
                required
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">Class Range *</label>
              <input
                required
                value={form.class_range}
                onChange={(e) => setForm({ ...form, class_range: e.target.value })}
                placeholder="उदाहरण: Class 6, 7, 8, 9 & 10"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">Track</label>
              <select
                value={form.track}
                onChange={(e) =>
                  setForm({ ...form, track: e.target.value as typeof form.track })
                }
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
              >
                <option value="pre_foundation">Pre-Foundation (1–5)</option>
                <option value="foundation">Foundation (6–10)</option>
                <option value="olympiad">Olympiad Preparation</option>
                <option value="other">Other</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">Boards (comma separated)</label>
              <input
                required
                value={form.boardsText}
                onChange={(e) => setForm({ ...form, boardsText: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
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
            <div>
              <label className="block text-xs font-bold mb-1">Subjects (एक लाइन = एक विषय)</label>
              <textarea
                rows={5}
                value={form.subjectsText}
                onChange={(e) => setForm({ ...form, subjectsText: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">Highlights (एक लाइन = एक पॉइंट)</label>
              <textarea
                rows={5}
                value={form.highlightsText}
                onChange={(e) => setForm({ ...form, highlightsText: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>
          <div className="flex gap-3">
            <button type="submit" className="rounded-xl bg-[#171717] px-5 py-2.5 text-sm font-bold text-white">
              Save
            </button>
            <button
              type="button"
              onClick={() => {
                setEditing(null);
                setCreating(false);
              }}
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
        <div className="grid grid-cols-1 gap-4">
          {classes.map((cls) => (
            <div key={cls.id} className="rounded-2xl border border-slate-200 bg-white p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <div>
                <span className="text-xs font-bold uppercase text-[#F4510B]">{cls.class_range}</span>
                <h3 className="text-lg font-extrabold text-[#171717]">{cls.title}</h3>
                <p className="text-xs text-slate-500 mt-1">
                  Boards: {cls.boards.join(', ')} • Subjects: {(cls.subjects || []).map((s) => (typeof s === 'string' ? s : s.name)).join(', ')}
                </p>
              </div>
              <button
                type="button"
                onClick={() => openEdit(cls)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 px-4 py-2 text-sm font-bold text-[#171717] hover:bg-slate-50 shrink-0"
              >
                <Pencil className="h-4 w-4" />
                Edit Class &amp; Subjects
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
