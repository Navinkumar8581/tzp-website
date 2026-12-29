import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  ArrowRight,
  BookOpen,
  BookText,
  Check,
  Eye,
  FileText,
  FolderOpen,
  Monitor,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { apiRequest } from '../../services/apiClient';
import { formatBytes } from '../../services/constants';
import type { LibraryChapter, LibraryClass, LibraryResource, LibrarySubject } from '../../types';
import { EmptyState, ErrorBanner, LoadingState, SuccessBanner } from '../../components/common/StateViews';
import { DocumentViewer, type ViewerDocument } from '../../components/library/DocumentViewer';
import { usePageMeta } from '../../hooks/usePageMeta';

type AdminTab = 'overview' | 'materials' | 'structure';

export function AdminLibraryPage() {
  const [tab, setTab] = useState<AdminTab>('materials');
  const [classes, setClasses] = useState<LibraryClass[]>([]);
  const [subjects, setSubjects] = useState<LibrarySubject[]>([]);
  const [chapters, setChapters] = useState<LibraryChapter[]>([]);
  const [resources, setResources] = useState<LibraryResource[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // Preview state
  const [previewDoc, setPreviewDoc] = useState<ViewerDocument | null>(null);

  // Upload resource state
  const [file, setFile] = useState<File | null>(null);
  const [track, setTrack] = useState<'school' | 'computer'>('school');
  const [classId, setClassId] = useState('');
  const [subjectId, setSubjectId] = useState('');
  const [chapterId, setChapterId] = useState('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [status, setStatus] = useState<'draft' | 'published'>('published');
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Material search/filter
  const [searchQuery, setSearchQuery] = useState('');
  const [filterTrack, setFilterTrack] = useState<'all' | 'school' | 'computer'>('all');
  const [filterStatus, setFilterStatus] = useState<'all' | 'published' | 'draft'>('all');

  // Inline Edit Resource state
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editStatus, setEditStatus] = useState<'draft' | 'published'>('published');
  const [replacingId, setReplacingId] = useState<number | null>(null);

  // Structure management state
  const [newClassTrack, setNewClassTrack] = useState<'school' | 'computer'>('school');
  const [newClassName, setNewClassName] = useState('');
  const [structClassId, setStructClassId] = useState('');
  const [newSubjectName, setNewSubjectName] = useState('');
  const [structSubjectId, setStructSubjectId] = useState('');
  const [newChapterNum, setNewChapterNum] = useState('');
  const [newChapterTitle, setNewChapterTitle] = useState('');

  // Quick Subject/Chapter creation inside Upload form
  const [quickSubject, setQuickSubject] = useState('');
  const [quickChapter, setQuickChapter] = useState('');

  // Inline structure edit
  const [editStruct, setEditStruct] = useState<{
    kind: 'class' | 'subject' | 'chapter';
    id: number;
    name: string;
    num?: string;
  } | null>(null);

  usePageMeta('Manage TZP Library');

  const load = async () => {
    setLoading(true);
    try {
      const [structRes, listRes] = await Promise.all([
        apiRequest<{ classes: LibraryClass[]; subjects: LibrarySubject[]; chapters: LibraryChapter[] }>(
          '/admin/library/structure'
        ),
        apiRequest<LibraryResource[]>('/admin/library/resources'),
      ]);
      setClasses(structRes.data.classes);
      setSubjects(structRes.data.subjects);
      setChapters(structRes.data.chapters);
      setResources(listRes.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load library');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const filteredClasses = classes.filter((c) => c.track === track);
  const filteredSubjects = subjects.filter((s) => s.library_class_id === Number(classId));
  const filteredChapters = chapters.filter(
    (ch) =>
      ch.library_class_id === Number(classId) &&
      (!subjectId || ch.library_subject_id === Number(subjectId))
  );

  const selectedStructClass = classes.find((c) => c.id === Number(structClassId)) ?? null;
  const structSubjects = subjects.filter((s) => s.library_class_id === Number(structClassId));
  const structChapters = chapters.filter(
    (ch) =>
      ch.library_class_id === Number(structClassId) &&
      (!structSubjectId || ch.library_subject_id === Number(structSubjectId))
  );

  const filteredResources = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return resources.filter((r) => {
      if (filterTrack !== 'all' && r.track !== filterTrack) return false;
      if (filterStatus !== 'all' && r.status !== filterStatus) return false;
      if (!q) return true;
      return (
        r.title.toLowerCase().includes(q) ||
        (r.class_name || '').toLowerCase().includes(q) ||
        (r.subject_name || '').toLowerCase().includes(q) ||
        (r.chapter_title || '').toLowerCase().includes(q) ||
        (r.original_filename || '').toLowerCase().includes(q)
      );
    });
  }, [resources, searchQuery, filterTrack, filterStatus]);

  const stats = useMemo(() => {
    const schoolClasses = classes.filter((c) => c.track === 'school').length;
    const computerCourses = classes.filter((c) => c.track === 'computer').length;
    const publishedCount = resources.filter((r) => r.status === 'published').length;
    const totalDownloads = resources.reduce((sum, r) => sum + Number(r.download_count || 0), 0);
    return { schoolClasses, computerCourses, publishedCount, totalDownloads };
  }, [classes, resources]);

  const notify = (msg: string) => {
    setError('');
    setSuccess(msg);
  };

  // --- Resource Actions ---
  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');

    if (!classId) return setError('Please select a Class / Course first.');
    if (title.trim().length < 2) return setError('Please enter a title (minimum 2 characters).');
    if (!file) return setError('Please select a PDF, PPT, or PPTX file.');
    if (file.size > 20 * 1024 * 1024) return setError('File size must be 20 MB or less.');

    setUploading(true);
    const fd = new FormData();
    fd.append('file', file);
    fd.append('title', title.trim());
    fd.append('description', description.trim());
    fd.append('track', track);
    fd.append('library_class_id', classId);
    if (subjectId) fd.append('library_subject_id', subjectId);
    if (chapterId) fd.append('library_chapter_id', chapterId);
    fd.append('status', status);

    try {
      await apiRequest('/admin/library/resources', { method: 'POST', body: fd });
      notify('Library resource uploaded successfully to Backblaze B2!');
      setFile(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
      setTitle('');
      setDescription('');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setUploading(false);
    }
  };

  const handleSaveEdit = async (r: LibraryResource) => {
    if (editTitle.trim().length < 2) return setError('Title must be at least 2 characters.');
    try {
      await apiRequest(`/admin/library/resources/${r.id}`, {
        method: 'PUT',
        body: JSON.stringify({
          title: editTitle.trim(),
          description: editDescription.trim() || null,
          track: r.track,
          library_class_id: r.library_class_id,
          library_subject_id: r.library_subject_id,
          library_chapter_id: r.library_chapter_id,
          status: editStatus,
        }),
      });
      setEditingId(null);
      notify('Resource details updated.');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Update failed');
    }
  };

  const handleReplaceFile = async (r: LibraryResource, nextFile: File | null) => {
    if (!nextFile) return;
    if (nextFile.size > 20 * 1024 * 1024) {
      setError('Replacement file must be 20 MB or less.');
      return;
    }
    if (!window.confirm(`Replace file for "${r.title}" with "${nextFile.name}"?`)) return;
    setReplacingId(r.id);
    setError('');
    try {
      const fd = new FormData();
      fd.append('file', nextFile);
      await apiRequest(`/admin/library/resources/${r.id}/replace`, { method: 'POST', body: fd });
      notify(`File for "${r.title}" replaced successfully.`);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Replace failed');
    } finally {
      setReplacingId(null);
    }
  };

  const handlePreview = async (r: LibraryResource) => {
    try {
      const res = await apiRequest<{ url: string; file_type: 'PDF' | 'PPT' | 'PPTX'; title: string }>(
        `/admin/library/resources/${r.id}/preview`
      );
      setPreviewDoc({
        id: r.id,
        title: res.data.title,
        url: res.data.url,
        fileType: res.data.file_type,
        fileSizeBytes: r.file_size_bytes,
        className: r.class_name,
        subjectName: r.subject_name,
        chapterTitle: r.chapter_title,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Preview failed');
    }
  };

  const toggleStatus = async (r: LibraryResource) => {
    const next = r.status === 'published' ? 'draft' : 'published';
    try {
      await apiRequest(`/admin/library/resources/${r.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status: next }),
      });
      notify(`"${r.title}" marked as ${next}.`);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Status update failed');
    }
  };

  const handleDelete = async (id: number) => {
    if (!window.confirm('Delete this resource and its stored file from Backblaze B2?')) return;
    try {
      await apiRequest(`/admin/library/resources/${id}`, { method: 'DELETE' });
      notify('Resource deleted.');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Delete failed');
    }
  };

  // --- Structure Actions ---
  const addClass = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newClassName.trim()) return;
    try {
      await apiRequest('/admin/library/classes', {
        method: 'POST',
        body: JSON.stringify({
          track: newClassTrack,
          name: newClassName.trim(),
          display_order: classes.filter((c) => c.track === newClassTrack).length + 1,
          is_active: true,
        }),
      });
      setNewClassName('');
      notify('Class / Course added.');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not add class/course');
    }
  };

  const addSubject = async (targetClassId: number, name: string, clear: () => void) => {
    if (!targetClassId || !name.trim()) return;
    try {
      await apiRequest('/admin/library/subjects', {
        method: 'POST',
        body: JSON.stringify({
          library_class_id: targetClassId,
          name: name.trim(),
          display_order: subjects.filter((s) => s.library_class_id === targetClassId).length + 1,
          is_active: true,
        }),
      });
      clear();
      notify('Subject added.');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not add subject');
    }
  };

  const addChapter = async (
    targetClassId: number,
    targetSubjectId: number | null,
    titleVal: string,
    numVal: string,
    clear: () => void
  ) => {
    if (!targetClassId || !titleVal.trim()) return;
    try {
      const parsedNum = Number(numVal);
      await apiRequest('/admin/library/chapters', {
        method: 'POST',
        body: JSON.stringify({
          library_class_id: targetClassId,
          library_subject_id: targetSubjectId,
          title: titleVal.trim(),
          chapter_number: parsedNum > 0 ? parsedNum : null,
          display_order: chapters.filter((ch) => ch.library_class_id === targetClassId).length + 1,
          is_active: true,
        }),
      });
      clear();
      notify('Chapter / Module added.');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not add chapter/module');
    }
  };

  const saveStructEdit = async () => {
    if (!editStruct || !editStruct.name.trim()) return;
    try {
      if (editStruct.kind === 'class') {
        const orig = classes.find((c) => c.id === editStruct.id);
        if (!orig) return;
        await apiRequest(`/admin/library/classes/${orig.id}`, {
          method: 'PUT',
          body: JSON.stringify({
            track: orig.track,
            name: editStruct.name.trim(),
            description: orig.description,
            display_order: orig.display_order,
            is_active: Boolean(orig.is_active ?? true),
          }),
        });
      } else if (editStruct.kind === 'subject') {
        const orig = subjects.find((s) => s.id === editStruct.id);
        if (!orig) return;
        await apiRequest(`/admin/library/subjects/${orig.id}`, {
          method: 'PUT',
          body: JSON.stringify({
            library_class_id: orig.library_class_id,
            name: editStruct.name.trim(),
            display_order: orig.display_order,
            is_active: Boolean(orig.is_active ?? true),
          }),
        });
      } else {
        const orig = chapters.find((ch) => ch.id === editStruct.id);
        if (!orig) return;
        const parsedNum = Number(editStruct.num);
        await apiRequest(`/admin/library/chapters/${orig.id}`, {
          method: 'PUT',
          body: JSON.stringify({
            library_class_id: orig.library_class_id,
            library_subject_id: orig.library_subject_id,
            title: editStruct.name.trim(),
            chapter_number: parsedNum > 0 ? parsedNum : null,
            display_order: orig.display_order,
            is_active: Boolean(orig.is_active ?? true),
          }),
        });
      }
      setEditStruct(null);
      notify('Structure item updated.');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Update failed');
    }
  };

  const deleteStructItem = async (kind: 'class' | 'subject' | 'chapter', id: number, label: string) => {
    if (!window.confirm(`Delete "${label}"?`)) return;
    try {
      const path = kind === 'class' ? 'classes' : kind === 'subject' ? 'subjects' : 'chapters';
      await apiRequest(`/admin/library/${path}/${id}`, { method: 'DELETE' });
      notify(`"${label}" deleted.`);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete item');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-[#171717]">Library Management</h1>
          <p className="text-sm text-neutral-600">
            Manage Academic &amp; Computer Courses structure, upload PDF/PPT/PPTX notes to Backblaze B2, replace files, and publish live.
          </p>
        </div>

        {/* Section Tabs */}
        <div className="inline-flex rounded-xl border border-neutral-200 bg-white p-1 self-start">
          {(
            [
              { id: 'overview', label: 'Overview', icon: Activity },
              { id: 'materials', label: 'Materials', icon: Upload },
              { id: 'structure', label: 'Structure', icon: FolderOpen },
            ] as const
          ).map((t) => {
            const Icon = t.icon;
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold cursor-pointer transition-colors ${
                  active ? 'bg-[#F4510B] text-white' : 'text-neutral-700 hover:bg-[#FFF8EB]'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {t.label}
              </button>
            );
          })}
        </div>
      </div>

      {error && <ErrorBanner message={error} />}
      {success && <SuccessBanner message={success} />}

      {/* OVERVIEW TAB */}
      {tab === 'overview' && (
        <div className="space-y-5">
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            {[
              { label: 'Academic Classes', value: stats.schoolClasses, icon: BookOpen },
              { label: 'Computer Courses', value: stats.computerCourses, icon: Monitor },
              { label: 'Subjects', value: subjects.length, icon: BookText },
              { label: 'Chapters / Modules', value: chapters.length, icon: FolderOpen },
              { label: 'Total Materials', value: resources.length, icon: FileText },
              { label: 'Total Downloads', value: stats.totalDownloads, icon: Upload },
            ].map((m) => {
              const Icon = m.icon;
              return (
                <div
                  key={m.label}
                  className="rounded-2xl border border-neutral-200 bg-white p-4 flex items-center gap-3"
                >
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FFF8EB] text-[#F4510B]">
                    <Icon className="h-5 w-5" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-xl font-extrabold text-[#171717]">{m.value}</p>
                    <p className="text-[11px] font-semibold text-neutral-500 truncate">{m.label}</p>
                  </div>
                </div>
              );
            })}
          </div>

          <section className="rounded-2xl border border-neutral-200 bg-white overflow-hidden">
            <header className="flex items-center justify-between gap-2 border-b border-neutral-100 px-5 py-3.5">
              <div>
                <h2 className="text-sm font-extrabold text-[#171717]">Recent Uploads</h2>
                <p className="text-xs text-neutral-500">Latest library files stored in Backblaze B2</p>
              </div>
              <button
                type="button"
                onClick={() => setTab('materials')}
                className="inline-flex items-center gap-1 rounded-lg bg-[#FFF8EB] px-3 py-1.5 text-xs font-bold text-[#F4510B] hover:bg-[#F4510B] hover:text-white cursor-pointer"
              >
                Manage Materials <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </header>
            {resources.length === 0 ? (
              <div className="p-8 text-center text-sm text-neutral-500">No uploads yet.</div>
            ) : (
              <div className="divide-y divide-neutral-100">
                {resources.slice(0, 6).map((r) => (
                  <div key={r.id} className="flex items-center justify-between gap-3 px-5 py-3">
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-bold text-[#171717] truncate">{r.title}</p>
                      <p className="text-xs text-neutral-500 truncate">
                        {r.class_name} {r.subject_name ? `• ${r.subject_name}` : ''} • {r.file_type} •{' '}
                        {formatBytes(r.file_size_bytes)}
                      </p>
                    </div>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                        r.status === 'published'
                          ? 'bg-emerald-50 text-emerald-700'
                          : 'bg-neutral-100 text-neutral-600'
                      }`}
                    >
                      {r.status}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* MATERIALS TAB */}
      {tab === 'materials' && (
        <div className="space-y-5">
          <form
            noValidate
            onSubmit={(e) => void handleUpload(e)}
            className="rounded-2xl border border-neutral-200 bg-white p-5 sm:p-6 space-y-4"
          >
            <h2 className="text-base sm:text-lg font-extrabold text-[#171717]">
              Upload PDF / PPT / PPTX Resource
            </h2>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <div>
                <label className="block text-xs font-bold mb-1">Track *</label>
                <select
                  value={track}
                  onChange={(e) => {
                    setTrack(e.target.value as 'school' | 'computer');
                    setClassId('');
                    setSubjectId('');
                    setChapterId('');
                  }}
                  className="w-full rounded-xl border border-neutral-300 px-3 py-2 text-sm bg-white"
                >
                  <option value="school">Academic (School Notes)</option>
                  <option value="computer">Computer Courses</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">
                  {track === 'school' ? 'Class *' : 'Course *'}
                </label>
                <select
                  value={classId}
                  onChange={(e) => {
                    setClassId(e.target.value);
                    setSubjectId('');
                    setChapterId('');
                    setError('');
                  }}
                  className="w-full rounded-xl border border-neutral-300 px-3 py-2 text-sm bg-white"
                >
                  <option value="">-- Select --</option>
                  {filteredClasses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              {track === 'school' && (
                <div>
                  <label className="block text-xs font-bold mb-1">Subject</label>
                  <select
                    value={subjectId}
                    onChange={(e) => setSubjectId(e.target.value)}
                    className="w-full rounded-xl border border-neutral-300 px-3 py-2 text-sm bg-white"
                  >
                    <option value="">-- Optional / Add below --</option>
                    {filteredSubjects.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              <div>
                <label className="block text-xs font-bold mb-1">Chapter / Module</label>
                <select
                  value={chapterId}
                  onChange={(e) => setChapterId(e.target.value)}
                  className="w-full rounded-xl border border-neutral-300 px-3 py-2 text-sm bg-white"
                >
                  <option value="">-- Optional --</option>
                  {filteredChapters.map((ch) => (
                    <option key={ch.id} value={ch.id}>
                      {ch.chapter_number ? `${ch.chapter_number}. ` : ''}
                      {ch.title}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">Title *</label>
                <input
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Chapter 1 Notes"
                  className="w-full rounded-xl border border-neutral-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label htmlFor="tzp-library-file" className="block text-xs font-bold mb-1">
                  File (PDF / PPT / PPTX, max 20MB) *
                </label>
                <input
                  id="tzp-library-file"
                  ref={fileInputRef}
                  type="file"
                  accept=".pdf,.ppt,.pptx,application/pdf,application/vnd.ms-powerpoint,application/vnd.openxmlformats-officedocument.presentationml.presentation"
                  onChange={(e) => {
                    const selected = e.target.files?.[0] || null;
                    setFile(selected);
                    if (selected) {
                      setError('');
                      if (!title.trim()) {
                        const base = selected.name
                          .replace(/\.[^.]+$/, '')
                          .replace(/[-_]+/g, ' ')
                          .trim();
                        if (base) setTitle(base.slice(0, 120));
                      }
                    }
                  }}
                  className="sr-only"
                />
                <label
                  htmlFor="tzp-library-file"
                  className="flex items-center justify-center gap-2 w-full rounded-xl border-2 border-dashed border-[#F4510B] bg-[#FFF8EB] px-4 py-3 text-sm font-bold text-[#F4510B] hover:bg-[#F4510B] hover:text-white transition-colors cursor-pointer select-none"
                >
                  <Upload className="h-4 w-4 shrink-0" />
                  {file ? 'Change PDF / PPT File' : 'Choose PDF / PPT File'}
                </label>
                {file && (
                  <p className="mt-1.5 text-xs font-semibold text-emerald-700 break-all">
                    Selected: {file.name} ({formatBytes(file.size)})
                  </p>
                )}
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-bold mb-1">Description (Optional)</label>
                <input
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full rounded-xl border border-neutral-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">Status</label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as 'draft' | 'published')}
                  className="w-full rounded-xl border border-neutral-300 px-3 py-2 text-sm bg-white"
                >
                  <option value="published">Published</option>
                  <option value="draft">Draft</option>
                </select>
              </div>
            </div>

            {classId && (
              <div className="flex flex-wrap gap-2.5 border-t border-neutral-100 pt-3">
                {track === 'school' && (
                  <div className="flex gap-2">
                    <input
                      value={quickSubject}
                      onChange={(e) => setQuickSubject(e.target.value)}
                      placeholder="Quick add Subject..."
                      className="rounded-lg border border-neutral-300 px-3 py-1.5 text-xs"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        void addSubject(Number(classId), quickSubject, () => setQuickSubject(''))
                      }
                      className="inline-flex items-center gap-1 rounded-lg bg-[#171717] px-3 py-1.5 text-xs font-bold text-white cursor-pointer"
                    >
                      <Plus className="h-3.5 w-3.5" /> Subject
                    </button>
                  </div>
                )}
                <div className="flex gap-2">
                  <input
                    value={quickChapter}
                    onChange={(e) => setQuickChapter(e.target.value)}
                    placeholder="Quick add Chapter..."
                    className="rounded-lg border border-neutral-300 px-3 py-1.5 text-xs"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      void addChapter(
                        Number(classId),
                        subjectId ? Number(subjectId) : null,
                        quickChapter,
                        '',
                        () => setQuickChapter('')
                      )
                    }
                    className="inline-flex items-center gap-1 rounded-lg bg-[#171717] px-3 py-1.5 text-xs font-bold text-white cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" /> Chapter
                  </button>
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={uploading}
              className="tzp-cta-btn inline-flex items-center justify-center gap-2 rounded-xl bg-[#F4510B] px-5 py-3 text-sm font-bold text-white hover:bg-[#D94506] disabled:opacity-60 cursor-pointer w-full sm:w-auto"
            >
              <Upload className="h-4 w-4" />
              {uploading ? 'Uploading...' : 'Upload Resource'}
            </button>
          </form>

          {/* Filter Bar for Admin List */}
          <div className="flex flex-col sm:flex-row gap-2.5">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-neutral-400" />
              <input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search materials by title, class, subject, chapter..."
                className="w-full rounded-xl border border-neutral-300 bg-white py-2 pl-9 pr-3 text-xs sm:text-sm"
              />
            </div>
            <select
              value={filterTrack}
              onChange={(e) => setFilterTrack(e.target.value as 'all' | 'school' | 'computer')}
              className="rounded-xl border border-neutral-300 bg-white px-3 py-2 text-xs sm:text-sm font-semibold"
            >
              <option value="all">All Tracks</option>
              <option value="school">Academic</option>
              <option value="computer">Computer Courses</option>
            </select>
            <select
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value as 'all' | 'published' | 'draft')}
              className="rounded-xl border border-neutral-300 bg-white px-3 py-2 text-xs sm:text-sm font-semibold"
            >
              <option value="all">All Status</option>
              <option value="published">Published</option>
              <option value="draft">Draft</option>
            </select>
          </div>

          {loading ? (
            <LoadingState />
          ) : filteredResources.length === 0 ? (
            <EmptyState
              title="No library resources found"
              description="Upload a PDF, PPT, or PPTX file above or adjust your filters."
            />
          ) : (
            <div className="overflow-x-auto rounded-2xl border border-neutral-200 bg-white">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-neutral-200 bg-[#F5F5F5] text-xs uppercase text-neutral-500">
                  <tr>
                    <th className="px-4 py-3">Title &amp; Description</th>
                    <th className="px-4 py-3">Location</th>
                    <th className="px-4 py-3">File</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-100">
                  {filteredResources.map((r) => (
                    <tr key={r.id}>
                      <td className="px-4 py-3 align-top">
                        {editingId === r.id ? (
                          <div className="space-y-2 min-w-[220px]">
                            <input
                              value={editTitle}
                              onChange={(e) => setEditTitle(e.target.value)}
                              className="w-full rounded-lg border border-neutral-300 px-2.5 py-1.5 text-xs font-bold"
                            />
                            <input
                              value={editDescription}
                              onChange={(e) => setEditDescription(e.target.value)}
                              placeholder="Description..."
                              className="w-full rounded-lg border border-neutral-300 px-2.5 py-1.5 text-xs"
                            />
                            <div className="flex items-center gap-2">
                              <select
                                value={editStatus}
                                onChange={(e) => setEditStatus(e.target.value as 'draft' | 'published')}
                                className="rounded-lg border border-neutral-300 px-2 py-1 text-xs"
                              >
                                <option value="published">Published</option>
                                <option value="draft">Draft</option>
                              </select>
                              <button
                                type="button"
                                onClick={() => void handleSaveEdit(r)}
                                className="inline-flex items-center gap-1 rounded-lg bg-[#F4510B] px-2.5 py-1 text-xs font-bold text-white cursor-pointer"
                              >
                                <Check className="h-3.5 w-3.5" /> Save
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingId(null)}
                                className="rounded-lg border border-neutral-300 px-2 py-1 text-xs cursor-pointer"
                              >
                                Cancel
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div>
                            <p className="font-bold text-[#171717]">{r.title}</p>
                            {r.description && (
                              <p className="text-xs text-neutral-500 line-clamp-1">{r.description}</p>
                            )}
                            <p className="text-[10px] text-neutral-400 mt-0.5">
                              {r.download_count || 0} downloads
                            </p>
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs text-neutral-600 align-top">
                        <span className="font-bold text-[#171717]">{r.class_name}</span>
                        {r.subject_name ? ` • ${r.subject_name}` : ''}
                        {r.chapter_title ? ` • ${r.chapter_title}` : ''}
                      </td>
                      <td className="px-4 py-3 text-xs align-top whitespace-nowrap">
                        <span className="font-bold">{r.file_type}</span> • {formatBytes(r.file_size_bytes)}
                      </td>
                      <td className="px-4 py-3 align-top">
                        <span
                          className={`rounded-full px-2.5 py-1 text-xs font-bold ${
                            r.status === 'published'
                              ? 'bg-emerald-50 text-emerald-700'
                              : 'bg-neutral-100 text-neutral-600'
                          }`}
                        >
                          {r.status}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right align-top">
                        <div className="inline-flex flex-wrap justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => void handlePreview(r)}
                            title="Preview full view"
                            className="rounded-lg border border-neutral-200 p-1.5 hover:border-[#F4510B] text-neutral-700 cursor-pointer"
                          >
                            <Eye className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingId(r.id);
                              setEditTitle(r.title);
                              setEditDescription(r.description || '');
                              setEditStatus(r.status === 'draft' ? 'draft' : 'published');
                            }}
                            title="Edit details"
                            className="rounded-lg border border-neutral-200 p-1.5 hover:border-[#F4510B] text-neutral-700 cursor-pointer"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <label
                            title="Replace file"
                            className="rounded-lg border border-neutral-200 p-1.5 hover:border-[#F4510B] text-neutral-700 cursor-pointer inline-flex items-center"
                          >
                            <RefreshCw
                              className={`h-3.5 w-3.5 ${replacingId === r.id ? 'animate-spin' : ''}`}
                            />
                            <input
                              type="file"
                              accept=".pdf,.ppt,.pptx,application/pdf,application/vnd.ms-powerpoint,application/vnd.openxmlformats-officedocument.presentationml.presentation"
                              className="sr-only"
                              onChange={(e) => {
                                const next = e.target.files?.[0] || null;
                                e.target.value = '';
                                void handleReplaceFile(r, next);
                              }}
                            />
                          </label>
                          <button
                            type="button"
                            onClick={() => void toggleStatus(r)}
                            className="rounded-lg border border-neutral-200 px-2.5 py-1 text-xs font-bold hover:border-[#F4510B] cursor-pointer"
                          >
                            {r.status === 'published' ? 'Unpublish' : 'Publish'}
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDelete(r.id)}
                            title="Delete"
                            className="rounded-lg border border-red-200 p-1.5 text-red-600 hover:bg-red-50 cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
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
      )}

      {/* STRUCTURE TAB */}
      {tab === 'structure' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {/* Classes / Courses */}
          <section className="rounded-2xl border border-neutral-200 bg-white overflow-hidden">
            <header className="border-b border-neutral-100 p-4 space-y-3">
              <h2 className="text-sm font-extrabold text-[#171717]">1. Classes &amp; Courses</h2>
              <form onSubmit={(e) => void addClass(e)} className="flex flex-wrap gap-2">
                <select
                  value={newClassTrack}
                  onChange={(e) => setNewClassTrack(e.target.value as 'school' | 'computer')}
                  className="rounded-lg border border-neutral-300 px-2 py-1.5 text-xs bg-white"
                >
                  <option value="school">Academic</option>
                  <option value="computer">Computer</option>
                </select>
                <input
                  value={newClassName}
                  onChange={(e) => setNewClassName(e.target.value)}
                  placeholder="e.g. Class 11 or Python"
                  className="min-w-0 flex-1 rounded-lg border border-neutral-300 px-2.5 py-1.5 text-xs"
                />
                <button
                  type="submit"
                  className="rounded-lg bg-[#F4510B] px-3 py-1.5 text-xs font-bold text-white cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </form>
            </header>
            <div className="max-h-[420px] overflow-y-auto divide-y divide-neutral-100">
              {classes.map((c) => {
                const selected = Number(structClassId) === c.id;
                const isEditing = editStruct?.kind === 'class' && editStruct.id === c.id;
                return (
                  <div
                    key={c.id}
                    className={`flex items-center justify-between gap-2 px-4 py-2.5 ${
                      selected ? 'bg-[#FFF8EB]' : 'hover:bg-neutral-50'
                    }`}
                  >
                    {isEditing ? (
                      <div className="flex items-center gap-1.5 flex-1">
                        <input
                          value={editStruct.name}
                          onChange={(e) => setEditStruct({ ...editStruct, name: e.target.value })}
                          className="min-w-0 flex-1 rounded border border-neutral-300 px-2 py-1 text-xs"
                        />
                        <button type="button" onClick={() => void saveStructEdit()} className="text-emerald-600 p-1 cursor-pointer">
                          <Check className="h-4 w-4" />
                        </button>
                        <button type="button" onClick={() => setEditStruct(null)} className="text-neutral-500 p-1 cursor-pointer">
                          <X className="h-4 w-4" />
                        </button>
                      </div>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            setStructClassId(String(c.id));
                            setStructSubjectId('');
                          }}
                          className="min-w-0 flex-1 text-left cursor-pointer"
                        >
                          <p className="text-xs font-extrabold text-[#171717] truncate">{c.name}</p>
                          <p className="text-[10px] text-neutral-500 uppercase">{c.track}</p>
                        </button>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => setEditStruct({ kind: 'class', id: c.id, name: c.name })}
                            className="p-1 text-neutral-400 hover:text-[#F4510B] cursor-pointer"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void deleteStructItem('class', c.id, c.name)}
                            className="p-1 text-neutral-400 hover:text-red-600 cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          </section>

          {/* Subjects */}
          <section className="rounded-2xl border border-neutral-200 bg-white overflow-hidden">
            <header className="border-b border-neutral-100 p-4 space-y-3">
              <h2 className="text-sm font-extrabold text-[#171717]">
                2. Subjects {selectedStructClass ? `(${selectedStructClass.name})` : ''}
              </h2>
              {selectedStructClass ? (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void addSubject(selectedStructClass.id, newSubjectName, () => setNewSubjectName(''));
                  }}
                  className="flex gap-2"
                >
                  <input
                    value={newSubjectName}
                    onChange={(e) => setNewSubjectName(e.target.value)}
                    placeholder="e.g. Science, Mathematics"
                    className="min-w-0 flex-1 rounded-lg border border-neutral-300 px-2.5 py-1.5 text-xs"
                  />
                  <button
                    type="submit"
                    className="rounded-lg bg-[#F4510B] px-3 py-1.5 text-xs font-bold text-white cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                </form>
              ) : (
                <p className="text-xs text-neutral-500">Select a class/course on the left first.</p>
              )}
            </header>
            <div className="max-h-[420px] overflow-y-auto divide-y divide-neutral-100">
              {structSubjects.length === 0 ? (
                <p className="p-4 text-xs text-neutral-400 text-center">No subjects yet.</p>
              ) : (
                structSubjects.map((s) => {
                  const selected = Number(structSubjectId) === s.id;
                  const isEditing = editStruct?.kind === 'subject' && editStruct.id === s.id;
                  return (
                    <div
                      key={s.id}
                      className={`flex items-center justify-between gap-2 px-4 py-2.5 ${
                        selected ? 'bg-[#FFF8EB]' : 'hover:bg-neutral-50'
                      }`}
                    >
                      {isEditing ? (
                        <div className="flex items-center gap-1.5 flex-1">
                          <input
                            value={editStruct.name}
                            onChange={(e) => setEditStruct({ ...editStruct, name: e.target.value })}
                            className="min-w-0 flex-1 rounded border border-neutral-300 px-2 py-1 text-xs"
                          />
                          <button type="button" onClick={() => void saveStructEdit()} className="text-emerald-600 p-1 cursor-pointer">
                            <Check className="h-4 w-4" />
                          </button>
                          <button type="button" onClick={() => setEditStruct(null)} className="text-neutral-500 p-1 cursor-pointer">
                            <X className="h-4 w-4" />
                          </button>
                        </div>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => setStructSubjectId(String(s.id))}
                            className="min-w-0 flex-1 text-left text-xs font-bold text-[#171717] truncate cursor-pointer"
                          >
                            {s.name}
                          </button>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => setEditStruct({ kind: 'subject', id: s.id, name: s.name })}
                              className="p-1 text-neutral-400 hover:text-[#F4510B] cursor-pointer"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => void deleteStructItem('subject', s.id, s.name)}
                              className="p-1 text-neutral-400 hover:text-red-600 cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </section>

          {/* Chapters / Modules */}
          <section className="rounded-2xl border border-neutral-200 bg-white overflow-hidden">
            <header className="border-b border-neutral-100 p-4 space-y-3">
              <h2 className="text-sm font-extrabold text-[#171717]">3. Chapters / Modules</h2>
              {selectedStructClass ? (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void addChapter(
                      selectedStructClass.id,
                      structSubjectId ? Number(structSubjectId) : null,
                      newChapterTitle,
                      newChapterNum,
                      () => {
                        setNewChapterTitle('');
                        setNewChapterNum('');
                      }
                    );
                  }}
                  className="flex gap-2"
                >
                  <input
                    value={newChapterNum}
                    onChange={(e) => setNewChapterNum(e.target.value)}
                    placeholder="#"
                    className="w-12 rounded-lg border border-neutral-300 px-2 py-1.5 text-xs"
                  />
                  <input
                    value={newChapterTitle}
                    onChange={(e) => setNewChapterTitle(e.target.value)}
                    placeholder="Chapter or module title"
                    className="min-w-0 flex-1 rounded-lg border border-neutral-300 px-2.5 py-1.5 text-xs"
                  />
                  <button
                    type="submit"
                    className="rounded-lg bg-[#F4510B] px-3 py-1.5 text-xs font-bold text-white cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                </form>
              ) : (
                <p className="text-xs text-neutral-500">Select a class/course first.</p>
              )}
            </header>
            <div className="max-h-[420px] overflow-y-auto divide-y divide-neutral-100">
              {structChapters.length === 0 ? (
                <p className="p-4 text-xs text-neutral-400 text-center">No chapters/modules yet.</p>
              ) : (
                structChapters.map((ch) => {
                  const isEditing = editStruct?.kind === 'chapter' && editStruct.id === ch.id;
                  return (
                    <div key={ch.id} className="flex items-center justify-between gap-2 px-4 py-2.5">
                      {isEditing ? (
                        <div className="flex items-center gap-1.5 flex-1">
                          <input
                            value={editStruct.num || ''}
                            onChange={(e) => setEditStruct({ ...editStruct, num: e.target.value })}
                            placeholder="#"
                            className="w-12 rounded border border-neutral-300 px-1.5 py-1 text-xs"
                          />
                          <input
                            value={editStruct.name}
                            onChange={(e) => setEditStruct({ ...editStruct, name: e.target.value })}
                            className="min-w-0 flex-1 rounded border border-neutral-300 px-2 py-1 text-xs"
                          />
                          <button type="button" onClick={() => void saveStructEdit()} className="text-emerald-600 p-1 cursor-pointer">
                            <Check className="h-4 w-4" />
                          </button>
                          <button type="button" onClick={() => setEditStruct(null)} className="text-neutral-500 p-1 cursor-pointer">
                            <X className="h-4 w-4" />
                          </button>
                        </div>
                      ) : (
                        <>
                          <p className="min-w-0 flex-1 text-xs font-bold text-[#171717] truncate">
                            {ch.chapter_number ? `${ch.chapter_number}. ` : ''}
                            {ch.title}
                          </p>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() =>
                                setEditStruct({
                                  kind: 'chapter',
                                  id: ch.id,
                                  name: ch.title,
                                  num: ch.chapter_number ? String(ch.chapter_number) : '',
                                })
                              }
                              className="p-1 text-neutral-400 hover:text-[#F4510B] cursor-pointer"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => void deleteStructItem('chapter', ch.id, ch.title)}
                              className="p-1 text-neutral-400 hover:text-red-600 cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </section>
        </div>
      )}

      {previewDoc && (
        <DocumentViewer
          doc={previewDoc}
          onClose={() => setPreviewDoc(null)}
          onDownload={() => {
            window.open(previewDoc.url, '_blank', 'noreferrer');
          }}
        />
      )}
    </div>
  );
}
