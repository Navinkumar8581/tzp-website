import { FormEvent, useCallback, useEffect, useState } from 'react';
import { Calendar, Copy, Edit3, Eye, EyeOff, Plus, Printer, Trash2, X } from 'lucide-react';
import { apiRequest } from '../../services/apiClient';
import { useAuth } from '../../context/AuthContext';
import { ErrorBanner, LoadingState } from '../../components/common/StateViews';
import { usePageMeta } from '../../hooks/usePageMeta';

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const;

interface TimetableEntry {
  id: number;
  batch_id: number;
  batch_name: string;
  batch_code: string;
  course_id: number;
  course_name: string;
  subject_id: number | null;
  subject_name: string | null;
  teacher_id: number | null;
  teacher_name: string | null;
  day_of_week: (typeof DAYS)[number];
  start_time: string;
  end_time: string;
  is_break: number;
  room_or_label: string | null;
  effective_from: string | null;
  effective_to: string | null;
  is_published: number;
}

export function ImsTimetablePage() {
  const { user, hasPermission } = useAuth();
  const canManage = user?.role === 'ADMIN' || hasPermission('timetable.manage');

  const [entries, setEntries] = useState<TimetableEntry[]>([]);
  const [batches, setBatches] = useState<Array<{ id: number; name: string; course_name: string }>>([]);
  const [teachers, setTeachers] = useState<Array<{ id: number; full_name: string }>>([]);
  const [subjects, setSubjects] = useState<Array<{ id: number; name: string }>>([]);

  const [viewMode, setViewMode] = useState<'weekly' | 'daily'>('weekly');
  const [selectedDay, setSelectedDay] = useState<(typeof DAYS)[number]>('Mon');
  const [batchFilter, setBatchFilter] = useState('');
  const [teacherFilter, setTeacherFilter] = useState('');

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  // Add/Edit Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<TimetableEntry | null>(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    batchId: '',
    subjectId: '',
    teacherId: '',
    dayOfWeek: 'Mon' as (typeof DAYS)[number],
    startTime: '08:00',
    endTime: '09:00',
    isBreak: false,
    roomOrLabel: '',
    effectiveFrom: '',
    effectiveTo: '',
    isPublished: true,
  });

  // Copy Modal
  const [copyOpen, setCopyOpen] = useState(false);
  const [copyForm, setCopyForm] = useState({ sourceBatchId: '', targetBatchId: '' });

  usePageMeta('Timetable Management — TZP IMS');

  useEffect(() => {
    const calls: Promise<unknown>[] = [
      apiRequest<{ batches: Array<{ id: number; name: string; course_name: string }> }>('/ims/batches'),
      apiRequest<{ subjects: Array<{ id: number; name: string }> }>('/ims/subjects'),
    ];
    if (user?.role === 'ADMIN') {
      calls.push(apiRequest<{ teachers: Array<{ id: number; full_name: string }> }>('/ims/teachers'));
    }
    Promise.all(calls)
      .then(([bRes, sRes, tRes]) => {
        setBatches((bRes as { data: { batches: typeof batches } }).data.batches);
        setSubjects((sRes as { data: { subjects: typeof subjects } }).data.subjects);
        if (tRes) {
          setTeachers((tRes as { data: { teachers: typeof teachers } }).data.teachers);
        }
      })
      .catch(() => {});
  }, [user?.role]);

  const loadEntries = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams();
      if (batchFilter) params.set('batchId', batchFilter);
      if (teacherFilter) params.set('teacherId', teacherFilter);
      if (viewMode === 'daily') params.set('dayOfWeek', selectedDay);
      const res = await apiRequest<{ entries: TimetableEntry[] }>(
        `/ims/timetable?${params.toString()}`
      );
      setEntries(res.data.entries);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load timetable');
    } finally {
      setLoading(false);
    }
  }, [batchFilter, teacherFilter, viewMode, selectedDay]);

  useEffect(() => {
    void loadEntries();
  }, [loadEntries]);

  const openCreate = () => {
    setEditing(null);
    setForm({
      batchId: batchFilter || (batches[0] ? String(batches[0].id) : ''),
      subjectId: '',
      teacherId: '',
      dayOfWeek: selectedDay,
      startTime: '08:00',
      endTime: '09:00',
      isBreak: false,
      roomOrLabel: '',
      effectiveFrom: '',
      effectiveTo: '',
      isPublished: true,
    });
    setModalOpen(true);
  };

  const openEdit = (e: TimetableEntry) => {
    setEditing(e);
    setForm({
      batchId: String(e.batch_id),
      subjectId: e.subject_id ? String(e.subject_id) : '',
      teacherId: e.teacher_id ? String(e.teacher_id) : '',
      dayOfWeek: e.day_of_week,
      startTime: e.start_time.slice(0, 5),
      endTime: e.end_time.slice(0, 5),
      isBreak: e.is_break === 1,
      roomOrLabel: e.room_or_label ?? '',
      effectiveFrom: e.effective_from ? String(e.effective_from).slice(0, 10) : '',
      effectiveTo: e.effective_to ? String(e.effective_to).slice(0, 10) : '',
      isPublished: e.is_published === 1,
    });
    setModalOpen(true);
  };

  const handleSave = async (ev: FormEvent) => {
    ev.preventDefault();
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const payload = {
        batchId: Number(form.batchId),
        subjectId: form.isBreak ? null : form.subjectId ? Number(form.subjectId) : null,
        teacherId: form.isBreak ? null : form.teacherId ? Number(form.teacherId) : null,
        dayOfWeek: form.dayOfWeek,
        startTime: form.startTime,
        endTime: form.endTime,
        isBreak: form.isBreak,
        roomOrLabel: form.roomOrLabel.trim() || null,
        effectiveFrom: form.effectiveFrom || null,
        effectiveTo: form.effectiveTo || null,
        isPublished: form.isPublished,
      };
      if (editing) {
        await apiRequest(`/ims/timetable/${editing.id}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
        setNotice('Timetable slot updated.');
      } else {
        await apiRequest('/ims/timetable', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        setNotice('Timetable slot added.');
      }
      setModalOpen(false);
      await loadEntries();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save timetable slot');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: number) => {
    if (!window.confirm('Delete this timetable slot?')) return;
    setError('');
    try {
      await apiRequest(`/ims/timetable/${id}`, { method: 'DELETE' });
      await loadEntries();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete slot');
    }
  };

  const handlePublishToggle = async (publish: boolean) => {
    setError('');
    try {
      await apiRequest('/ims/timetable/publish', {
        method: 'POST',
        body: JSON.stringify({
          batchId: batchFilter ? Number(batchFilter) : null,
          isPublished: publish,
        }),
      });
      setNotice(publish ? 'Timetable published.' : 'Timetable unpublished.');
      await loadEntries();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update publish status');
    }
  };

  const handleCopy = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      const res = await apiRequest<{ copied: number; skipped: string[] }>('/ims/timetable/copy', {
        method: 'POST',
        body: JSON.stringify({
          sourceBatchId: Number(copyForm.sourceBatchId),
          targetBatchId: Number(copyForm.targetBatchId),
          isPublished: false,
        }),
      });
      setCopyOpen(false);
      setNotice(
        `Copied ${res.data.copied} slot(s).${
          res.data.skipped.length > 0 ? ` Skipped ${res.data.skipped.length} due to conflicts.` : ''
        }`
      );
      await loadEntries();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to copy timetable');
    }
  };

  const visibleDays = viewMode === 'daily' ? [selectedDay] : DAYS.slice(0, 6);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between print:hidden">
        <div>
          <h1 className="text-2xl font-extrabold text-[#101C3A]">Timetable Management</h1>
          <p className="text-sm text-slate-600">
            Weekly &amp; daily coaching schedules with automatic teacher and batch conflict detection.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-extrabold text-[#101C3A] cursor-pointer"
          >
            <Printer className="h-4 w-4" />
            Print / PDF
          </button>
          {canManage && (
            <>
              <button
                type="button"
                onClick={() => setCopyOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-extrabold text-[#101C3A] cursor-pointer"
              >
                <Copy className="h-4 w-4" />
                Copy Batch
              </button>
              <button
                type="button"
                onClick={openCreate}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#F47721] hover:bg-[#D94506] px-4 py-2 text-xs font-extrabold text-white shadow-sm cursor-pointer"
              >
                <Plus className="h-4 w-4" />
                Add Slot
              </button>
            </>
          )}
        </div>
      </div>

      {error && <ErrorBanner message={error} />}
      {notice && (
        <div className="rounded-xl border border-[#16A36A]/40 bg-[#16A36A]/10 px-4 py-3 text-xs font-bold text-[#101C3A]">
          {notice}
        </div>
      )}

      {/* Filters & View Switch */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 print:hidden">
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setViewMode('weekly')}
            className={`rounded-xl px-3.5 py-2 text-xs font-extrabold cursor-pointer ${
              viewMode === 'weekly' ? 'bg-[#101C3A] text-[#FFC928]' : 'bg-slate-100 text-slate-700'
            }`}
          >
            Weekly View
          </button>
          <button
            type="button"
            onClick={() => setViewMode('daily')}
            className={`rounded-xl px-3.5 py-2 text-xs font-extrabold cursor-pointer ${
              viewMode === 'daily' ? 'bg-[#101C3A] text-[#FFC928]' : 'bg-slate-100 text-slate-700'
            }`}
          >
            Daily View
          </button>
          {viewMode === 'daily' && (
            <select
              value={selectedDay}
              onChange={(e) => setSelectedDay(e.target.value as (typeof DAYS)[number])}
              className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-bold"
            >
              {DAYS.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          )}
        </div>

        <div className="flex flex-wrap gap-2">
          <select
            value={batchFilter}
            onChange={(e) => setBatchFilter(e.target.value)}
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold"
          >
            <option value="">All Batches</option>
            {batches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name} ({b.course_name})
              </option>
            ))}
          </select>
          {user?.role === 'ADMIN' && (
            <>
              <select
                value={teacherFilter}
                onChange={(e) => setTeacherFilter(e.target.value)}
                className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold"
              >
                <option value="">All Teachers</option>
                {teachers.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.full_name}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => void handlePublishToggle(true)}
                className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-2 text-xs font-bold text-[#16A36A] cursor-pointer"
              >
                <Eye className="h-3.5 w-3.5" />
                Publish
              </button>
              <button
                type="button"
                onClick={() => void handlePublishToggle(false)}
                className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-2 text-xs font-bold text-slate-600 cursor-pointer"
              >
                <EyeOff className="h-3.5 w-3.5" />
                Unpublish
              </button>
            </>
          )}
        </div>
      </div>

      {/* Weekly / Daily Grid */}
      {loading ? (
        <LoadingState message="Loading timetable..." />
      ) : (
        <div className={`grid grid-cols-1 ${viewMode === 'weekly' ? 'md:grid-cols-2 lg:grid-cols-3' : ''} gap-4`}>
          {visibleDays.map((day) => {
            const dayEntries = entries.filter((e) => e.day_of_week === day);
            return (
              <div key={day} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs space-y-3">
                <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                  <h2 className="text-sm font-extrabold text-[#101C3A] flex items-center gap-1.5">
                    <Calendar className="h-4 w-4 text-[#F47721]" />
                    {day}
                  </h2>
                  <span className="text-[11px] font-bold text-slate-500">
                    {dayEntries.length} slot(s)
                  </span>
                </div>

                {dayEntries.length === 0 ? (
                  <p className="py-6 text-center text-xs text-slate-400">No classes scheduled.</p>
                ) : (
                  <div className="space-y-2">
                    {dayEntries.map((slot) => (
                      <div
                        key={slot.id}
                        className={`rounded-xl border p-3 text-xs ${
                          slot.is_break === 1
                            ? 'border-[#FFC928] bg-[#FFF8EB]'
                            : slot.is_published === 1
                              ? 'border-slate-200 bg-slate-50'
                              : 'border-dashed border-slate-300 bg-slate-50/50 opacity-75'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono font-extrabold text-[#F47721]">
                            {slot.start_time.slice(0, 5)} – {slot.end_time.slice(0, 5)}
                          </span>
                          {canManage && (
                            <div className="flex items-center gap-1 print:hidden">
                              <button
                                type="button"
                                onClick={() => openEdit(slot)}
                                className="p-1 text-slate-500 hover:text-[#101C3A] cursor-pointer"
                              >
                                <Edit3 className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleDelete(slot.id)}
                                className="p-1 text-slate-500 hover:text-[#DC3545] cursor-pointer"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          )}
                        </div>
                        <p className="mt-1 font-extrabold text-[#101C3A]">
                          {slot.is_break === 1
                            ? slot.room_or_label || 'Break Period'
                            : slot.subject_name || slot.course_name}
                        </p>
                        <p className="text-[11px] text-slate-600">
                          {slot.batch_name}
                          {slot.teacher_name ? ` • ${slot.teacher_name}` : ''}
                          {slot.room_or_label && slot.is_break === 0 ? ` • ${slot.room_or_label}` : ''}
                        </p>
                        {slot.is_published === 0 && (
                          <span className="mt-1 inline-block rounded bg-slate-200 px-1.5 py-0.5 text-[10px] font-bold text-slate-600">
                            Draft
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Add/Edit Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-extrabold text-[#101C3A]">
                {editing ? 'Edit Timetable Slot' : 'Add Timetable Slot'}
              </h2>
              <button type="button" onClick={() => setModalOpen(false)}>
                <X className="h-5 w-5 text-slate-400" />
              </button>
            </div>
            <form onSubmit={handleSave} className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-[#101C3A] mb-1">Batch *</label>
                  <select
                    required
                    value={form.batchId}
                    onChange={(e) => setForm({ ...form, batchId: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  >
                    <option value="">Select Batch</option>
                    {batches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name} ({b.course_name})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#101C3A] mb-1">Day *</label>
                  <select
                    value={form.dayOfWeek}
                    onChange={(e) =>
                      setForm({ ...form, dayOfWeek: e.target.value as (typeof DAYS)[number] })
                    }
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  >
                    {DAYS.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-[#101C3A] mb-1">Start Time *</label>
                  <input
                    type="time"
                    required
                    value={form.startTime}
                    onChange={(e) => setForm({ ...form, startTime: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#101C3A] mb-1">End Time *</label>
                  <input
                    type="time"
                    required
                    value={form.endTime}
                    onChange={(e) => setForm({ ...form, endTime: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <label className="flex items-center gap-2 text-xs font-bold text-[#101C3A]">
                <input
                  type="checkbox"
                  checked={form.isBreak}
                  onChange={(e) => setForm({ ...form, isBreak: e.target.checked })}
                  className="accent-[#F47721]"
                />
                Break Period (No teacher/subject)
              </label>

              {!form.isBreak && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-[#101C3A] mb-1">Subject</label>
                    <select
                      value={form.subjectId}
                      onChange={(e) => setForm({ ...form, subjectId: e.target.value })}
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                    >
                      <option value="">General / Course Class</option>
                      {subjects.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-[#101C3A] mb-1">Teacher</label>
                    <select
                      value={form.teacherId}
                      onChange={(e) => setForm({ ...form, teacherId: e.target.value })}
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                    >
                      <option value="">Unassigned</option>
                      {teachers.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.full_name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-[#101C3A] mb-1">
                  Room / Label (Optional)
                </label>
                <input
                  value={form.roomOrLabel}
                  onChange={(e) => setForm({ ...form, roomOrLabel: e.target.value })}
                  placeholder={form.isBreak ? 'e.g. Lunch Break' : 'e.g. Lab 1, Hall A'}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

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
                  {saving ? 'Checking & Saving...' : 'Save Slot'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Copy Modal */}
      {copyOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-extrabold text-[#101C3A]">Copy Batch Timetable</h2>
              <button type="button" onClick={() => setCopyOpen(false)}>
                <X className="h-5 w-5 text-slate-400" />
              </button>
            </div>
            <form onSubmit={handleCopy} className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-[#101C3A] mb-1">Source Batch *</label>
                <select
                  required
                  value={copyForm.sourceBatchId}
                  onChange={(e) => setCopyForm({ ...copyForm, sourceBatchId: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value="">Select Source Batch</option>
                  {batches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-[#101C3A] mb-1">Target Batch *</label>
                <select
                  required
                  value={copyForm.targetBatchId}
                  onChange={(e) => setCopyForm({ ...copyForm, targetBatchId: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value="">Select Target Batch</option>
                  {batches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCopyOpen(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-[#101C3A] px-5 py-2 text-xs font-extrabold text-[#FFC928] cursor-pointer"
                >
                  Copy Timetable
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
