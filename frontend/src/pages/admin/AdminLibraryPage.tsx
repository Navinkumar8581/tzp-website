import { useEffect, useRef, useState } from 'react';
import { Trash2, Upload, Plus } from 'lucide-react';
import { apiRequest } from '../../services/apiClient';
import { formatBytes } from '../../services/constants';
import type { LibraryChapter, LibraryClass, LibraryResource, LibrarySubject } from '../../types';
import { EmptyState, ErrorBanner, LoadingState, SuccessBanner } from '../../components/common/StateViews';
import { usePageMeta } from '../../hooks/usePageMeta';

export function AdminLibraryPage() {
  const [classes, setClasses] = useState<LibraryClass[]>([]);
  const [subjects, setSubjects] = useState<LibrarySubject[]>([]);
  const [chapters, setChapters] = useState<LibraryChapter[]>([]);
  const [resources, setResources] = useState<LibraryResource[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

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

  // Quick subject/chapter creation
  const [newSubjectName, setNewSubjectName] = useState('');
  const [newChapterTitle, setNewChapterTitle] = useState('');

  usePageMeta('Manage TZP Library');

  const load = async () => {
    setLoading(true);
    try {
      const [structRes, listRes] = await Promise.all([
        apiRequest<{ classes: LibraryClass[]; subjects: LibrarySubject[]; chapters: LibraryChapter[] }>('/admin/library/structure'),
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
    (ch) => ch.library_class_id === Number(classId) && (!subjectId || ch.library_subject_id === Number(subjectId))
  );

  const handleAddSubject = async () => {
    if (!classId || !newSubjectName.trim()) return;
    try {
      await apiRequest('/admin/library/subjects', {
        method: 'POST',
        body: JSON.stringify({ library_class_id: Number(classId), name: newSubjectName.trim() }),
      });
      setNewSubjectName('');
      setSuccess('Subject जोड़ा गया।');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Subject creation failed');
    }
  };

  const handleAddChapter = async () => {
    if (!classId || !newChapterTitle.trim()) return;
    try {
      await apiRequest('/admin/library/chapters', {
        method: 'POST',
        body: JSON.stringify({
          library_class_id: Number(classId),
          library_subject_id: subjectId ? Number(subjectId) : null,
          title: newChapterTitle.trim(),
        }),
      });
      setNewChapterTitle('');
      setSuccess('Chapter जोड़ा गया।');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Chapter creation failed');
    }
  };

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');

    if (!classId) {
      setError('Please select a Class / Course first.');
      return;
    }
    const cleanTitle = title.trim();
    if (cleanTitle.length < 2) {
      setError('Please enter a title (minimum 2 characters).');
      return;
    }
    if (!file) {
      setError('Please select a PDF, PPT, or PPTX file.');
      return;
    }
    if (file.size > 20 * 1024 * 1024) {
      setError('File size must be 20 MB or less.');
      return;
    }

    setUploading(true);

    const fd = new FormData();
    fd.append('file', file);
    fd.append('title', cleanTitle);
    fd.append('description', description.trim());
    fd.append('track', track);
    fd.append('library_class_id', classId);
    if (subjectId) fd.append('library_subject_id', subjectId);
    if (chapterId) fd.append('library_chapter_id', chapterId);
    fd.append('status', status);

    try {
      await apiRequest('/admin/library/resources', { method: 'POST', body: fd });
      setSuccess('Library resource uploaded successfully to Backblaze B2!');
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

  const toggleStatus = async (r: LibraryResource) => {
    const next = r.status === 'published' ? 'draft' : 'published';
    try {
      await apiRequest(`/admin/library/resources/${r.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status: next }),
      });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Status update failed');
    }
  };

  const handleDelete = async (id: number) => {
    if (!window.confirm('क्या आप इस फ़ाइल को हटाना चाहते हैं?')) return;
    try {
      await apiRequest(`/admin/library/resources/${id}`, { method: 'DELETE' });
      setSuccess('संसाधन हटाया गया।');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Delete failed');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-[#171717]">Library Management</h1>
        <p className="text-sm text-slate-600">Published PDF/PPT संसाधन बिना किसी student login के सार्वजनिक रूप से उपलब्ध होते हैं।</p>
      </div>

      {error && <ErrorBanner message={error} />}
      {success && <SuccessBanner message={success} />}

      <form noValidate onSubmit={(e) => void handleUpload(e)} className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4">
        <h2 className="text-lg font-extrabold text-[#171717]">Upload PDF / PPT / PPTX Resource</h2>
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
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
            >
              <option value="school">School Notes</option>
              <option value="computer">Computer Learning</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-bold mb-1">{track === 'school' ? 'Class *' : 'Course *'}</label>
            <select value={classId} onChange={(e) => { setClassId(e.target.value); setSubjectId(''); setChapterId(''); setError(''); }} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white">
              <option value="">-- Select --</option>
              {filteredClasses.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          </div>
          {track === 'school' && (
            <div>
              <label className="block text-xs font-bold mb-1">Subject</label>
              <select value={subjectId} onChange={(e) => setSubjectId(e.target.value)} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white">
                <option value="">-- Select / Add new --</option>
                {filteredSubjects.map((s) => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </select>
            </div>
          )}
          <div>
            <label className="block text-xs font-bold mb-1">Chapter (Optional)</label>
            <select value={chapterId} onChange={(e) => setChapterId(e.target.value)} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white">
              <option value="">-- Select --</option>
              {filteredChapters.map((ch) => (
                <option key={ch.id} value={ch.id}>{ch.title}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-bold mb-1">Title *</label>
            <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Chapter 1 Notes" className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
          </div>
          <div>
            <label htmlFor="tzp-library-file" className="block text-xs font-bold mb-1">
              File (PDF/PPT/PPTX, max 20MB) *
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
                    const base = selected.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ').trim();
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
            <input value={description} onChange={(e) => setDescription(e.target.value)} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm" />
          </div>
          <div>
            <label className="block text-xs font-bold mb-1">Status</label>
            <select value={status} onChange={(e) => setStatus(e.target.value as 'draft' | 'published')} className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white">
              <option value="published">Published</option>
              <option value="draft">Draft</option>
            </select>
          </div>
        </div>

        {/* Quick Subject / Chapter creation helpers */}
        {classId && (
          <div className="flex flex-wrap gap-3 border-t border-slate-100 pt-4">
            {track === 'school' && (
              <div className="flex gap-2">
                <input value={newSubjectName} onChange={(e) => setNewSubjectName(e.target.value)} placeholder="New Subject..." className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs" />
                <button type="button" onClick={() => void handleAddSubject()} className="inline-flex items-center gap-1 rounded-lg bg-slate-800 px-3 py-1.5 text-xs font-bold text-white">
                  <Plus className="h-3.5 w-3.5" /> Subject
                </button>
              </div>
            )}
            <div className="flex gap-2">
              <input value={newChapterTitle} onChange={(e) => setNewChapterTitle(e.target.value)} placeholder="New Chapter..." className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs" />
              <button type="button" onClick={() => void handleAddChapter()} className="inline-flex items-center gap-1 rounded-lg bg-slate-800 px-3 py-1.5 text-xs font-bold text-white">
                <Plus className="h-3.5 w-3.5" /> Chapter
              </button>
            </div>
          </div>
        )}

        {error && <ErrorBanner message={error} />}
        {success && <SuccessBanner message={success} />}

        <button type="submit" disabled={uploading} className="tzp-cta-btn inline-flex items-center justify-center gap-2 rounded-xl bg-[#F4510B] px-5 py-3 text-sm font-bold text-white hover:bg-[#D94506] disabled:opacity-60 cursor-pointer w-full sm:w-auto">
          <Upload className="h-4 w-4" />
          {uploading ? 'Uploading...' : 'Upload Resource'}
        </button>
      </form>

      {loading ? (
        <LoadingState />
      ) : resources.length === 0 ? (
        <EmptyState title="कोई Library संसाधन नहीं" description="ऊपर से PDF या PPT नोट्स अपलोड करें।" />
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Title</th>
                <th className="px-4 py-3">Class / Course</th>
                <th className="px-4 py-3">Type / Size</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {resources.map((r) => (
                <tr key={r.id}>
                  <td className="px-4 py-3 font-bold text-[#171717]">{r.title}</td>
                  <td className="px-4 py-3 text-slate-600">
                    {r.class_name} {r.subject_name ? `• ${r.subject_name}` : ''}
                  </td>
                  <td className="px-4 py-3 text-xs">{r.file_type} • {formatBytes(r.file_size_bytes)}</td>
                  <td className="px-4 py-3">
                    <span className={`rounded-full px-2.5 py-1 text-xs font-bold ${r.status === 'published' ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-700'}`}>
                      {r.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right space-x-2">
                    <button type="button" onClick={() => void toggleStatus(r)} className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-semibold">
                      {r.status === 'published' ? 'Unpublish' : 'Publish'}
                    </button>
                    <button type="button" onClick={() => void handleDelete(r.id)} className="rounded-lg border border-red-200 px-2.5 py-1.5 text-xs font-semibold text-red-700">
                      <Trash2 className="h-3.5 w-3.5" />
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
