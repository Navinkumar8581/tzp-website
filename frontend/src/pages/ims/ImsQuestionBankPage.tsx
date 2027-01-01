import { FormEvent, useCallback, useEffect, useState } from 'react';
import {
  Copy,
  Download,
  Eye,
  FileUp,
  Image as ImageIcon,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { apiRequest, getApiBaseUrl } from '../../services/apiClient';
import { ErrorBanner, LoadingState } from '../../components/common/StateViews';
import { usePageMeta } from '../../hooks/usePageMeta';

const QUESTION_TYPES = [
  'MCQ',
  'MSQ',
  'TRUE_FALSE',
  'FILL_BLANK',
  'ONE_WORD',
  'SHORT_ANSWER',
  'LONG_ANSWER',
  'MATCH',
  'NUMERICAL',
  'IMAGE_BASED',
] as const;

interface QuestionRow {
  id: number;
  course_id: number;
  course_name: string;
  subject_id: number | null;
  subject_name: string | null;
  chapter_name: string;
  topic_name: string | null;
  question_type: string;
  difficulty: 'Easy' | 'Medium' | 'Hard';
  title: string;
  description: string | null;
  image_url: string | null;
  marks: string;
  negative_marks: string;
  status: 'Draft' | 'Published' | 'Archived';
}

export function ImsQuestionBankPage() {
  const [questions, setQuestions] = useState<QuestionRow[]>([]);
  const [courses, setCourses] = useState<Array<{ id: number; name: string }>>([]);
  const [subjects, setSubjects] = useState<Array<{ id: number; name: string }>>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [courseFilter, setCourseFilter] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [diffFilter, setDiffFilter] = useState('');
  const [search, setSearch] = useState('');

  // Create Question Modal
  const [showCreate, setShowCreate] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    courseId: '',
    subjectId: '',
    chapterName: '',
    topicName: '',
    questionType: 'MCQ',
    difficulty: 'Medium',
    title: '',
    description: '',
    marks: '1',
    negativeMarks: '0',
    correctAnswer: 'A',
    explanation: '',
    optA: '',
    optB: '',
    optC: '',
    optD: '',
  });

  // Bulk Import Modal
  const [importOpen, setImportOpen] = useState(false);
  const [importCourseId, setImportCourseId] = useState('');
  const [csvText, setCsvText] = useState('');
  const [importResult, setImportResult] = useState<{
    importedCount: number;
    errorCount: number;
    errors: Array<{ row: number; message: string }>;
  } | null>(null);

  // Preview Modal
  const [preview, setPreview] = useState<{
    question: QuestionRow & { explanation: string | null; correct_answer_json: unknown };
    options: Array<{ option_label: string; option_text: string; is_correct: number }>;
  } | null>(null);

  usePageMeta('Question Bank — TZP IMS');

  useEffect(() => {
    Promise.all([
      apiRequest<{ courses: Array<{ id: number; name: string }> }>('/ims/courses?active=true'),
      apiRequest<{ subjects: Array<{ id: number; name: string }> }>('/ims/subjects'),
    ])
      .then(([cRes, sRes]) => {
        setCourses(cRes.data.courses);
        setSubjects(sRes.data.subjects);
        if (cRes.data.courses.length > 0) {
          const first = String(cRes.data.courses[0].id);
          setForm((f) => ({ ...f, courseId: first }));
          setImportCourseId(first);
        }
      })
      .catch(() => {});
  }, []);

  const loadQuestions = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams();
      if (courseFilter) params.set('courseId', courseFilter);
      if (typeFilter) params.set('questionType', typeFilter);
      if (diffFilter) params.set('difficulty', diffFilter);
      if (search.trim()) params.set('q', search.trim());
      const res = await apiRequest<{ questions: QuestionRow[] }>(
        `/ims/question-bank?${params.toString()}`
      );
      setQuestions(res.data.questions);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load questions');
    } finally {
      setLoading(false);
    }
  }, [courseFilter, typeFilter, diffFilter, search]);

  useEffect(() => {
    void loadQuestions();
  }, [loadQuestions]);

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      const options: Array<{ optionLabel: string; optionText: string; isCorrect: boolean }> = [];
      const corrList = form.correctAnswer
        .split(',')
        .map((s) => s.trim().toUpperCase());
      if (['MCQ', 'MSQ', 'TRUE_FALSE', 'IMAGE_BASED'].includes(form.questionType)) {
        if (form.optA.trim())
          options.push({ optionLabel: 'A', optionText: form.optA.trim(), isCorrect: corrList.includes('A') });
        if (form.optB.trim())
          options.push({ optionLabel: 'B', optionText: form.optB.trim(), isCorrect: corrList.includes('B') });
        if (form.optC.trim())
          options.push({ optionLabel: 'C', optionText: form.optC.trim(), isCorrect: corrList.includes('C') });
        if (form.optD.trim())
          options.push({ optionLabel: 'D', optionText: form.optD.trim(), isCorrect: corrList.includes('D') });
      }

      await apiRequest('/ims/question-bank', {
        method: 'POST',
        body: JSON.stringify({
          courseId: Number(form.courseId),
          subjectId: form.subjectId ? Number(form.subjectId) : null,
          chapterName: form.chapterName.trim(),
          topicName: form.topicName.trim() || null,
          questionType: form.questionType,
          difficulty: form.difficulty,
          title: form.title.trim(),
          description: form.description.trim() || null,
          marks: Number(form.marks) || 1,
          negativeMarks: Number(form.negativeMarks) || 0,
          correctAnswer: form.correctAnswer.trim() || null,
          explanation: form.explanation.trim() || null,
          options,
        }),
      });
      setShowCreate(false);
      setNotice('Question added to Question Bank.');
      await loadQuestions();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save question');
    } finally {
      setSaving(false);
    }
  };

  const handleDuplicate = async (id: number) => {
    try {
      await apiRequest(`/ims/question-bank/${id}/duplicate`, { method: 'POST' });
      setNotice('Question duplicated as Draft.');
      await loadQuestions();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to duplicate');
    }
  };

  const handleDelete = async (id: number) => {
    if (!window.confirm('Delete this question?')) return;
    setError('');
    try {
      await apiRequest(`/ims/question-bank/${id}`, { method: 'DELETE' });
      await loadQuestions();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Cannot delete question');
    }
  };

  const handleImageUpload = async (id: number, file: File) => {
    const fd = new FormData();
    fd.append('image', file);
    try {
      await apiRequest(`/ims/question-bank/${id}/image`, { method: 'POST', body: fd });
      await loadQuestions();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to upload image');
    }
  };

  const openPreview = async (id: number) => {
    try {
      const res = await apiRequest<NonNullable<typeof preview>>(`/ims/question-bank/${id}`);
      setPreview(res.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load preview');
    }
  };

  const handleDownloadTemplate = () => {
    const header =
      'chapter_name,topic_name,question_type,difficulty,title,description,option_a,option_b,option_c,option_d,correct_answer,marks,negative_marks,explanation\n';
    const sample =
      '"Number Systems","Real Numbers","MCQ","Easy","What is the HCF of 12 and 18?","","4","6","12","2","B",1,0,"6 divides both 12 and 18"\n';
    const blob = new Blob(['\uFEFF' + header + sample], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'tzp-question-import-template.csv';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleExportCsv = async () => {
    try {
      const res = await fetch(`${getApiBaseUrl()}/ims/question-bank/export/csv`, {
        credentials: 'include',
      });
      if (!res.ok) throw new Error('Failed to export CSV');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'tzp-question-bank-export.csv';
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Export failed');
    }
  };

  const handleBulkImport = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      const res = await apiRequest<NonNullable<typeof importResult>>('/ims/question-bank/import-csv', {
        method: 'POST',
        body: JSON.stringify({
          courseId: Number(importCourseId),
          csvText,
        }),
      });
      setImportResult(res.data);
      await loadQuestions();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Import failed');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-extrabold text-[#101C3A]">Question Bank</h1>
          <p className="text-sm text-slate-600">
            Centralized repository organized by Course, Subject, Chapter, and Topic.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => void handleExportCsv()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-extrabold text-[#101C3A] cursor-pointer"
          >
            <Download className="h-4 w-4" />
            Export CSV
          </button>
          <button
            type="button"
            onClick={() => {
              setImportResult(null);
              setImportOpen(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#101C3A] px-3.5 py-2 text-xs font-extrabold text-[#FFC928] cursor-pointer"
          >
            <FileUp className="h-4 w-4" />
            Bulk Import CSV
          </button>
          <button
            type="button"
            onClick={() => setShowCreate(true)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#F47721] hover:bg-[#D94506] px-4 py-2 text-xs font-extrabold text-white cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            Add Question
          </button>
        </div>
      </div>

      {error && <ErrorBanner message={error} />}
      {notice && (
        <div className="rounded-xl border border-[#16A36A]/40 bg-[#16A36A]/10 px-4 py-3 text-xs font-bold text-[#101C3A]">
          {notice}
        </div>
      )}

      {/* Filters */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 rounded-2xl border border-slate-200 bg-white p-4">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search title, chapter, topic..."
            className="w-full rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-3 py-2 text-sm"
          />
        </div>
        <select
          value={courseFilter}
          onChange={(e) => setCourseFilter(e.target.value)}
          className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold"
        >
          <option value="">All Courses</option>
          {courses.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        <select
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value)}
          className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold"
        >
          <option value="">All Types</option>
          {QUESTION_TYPES.map((t) => (
            <option key={t} value={t}>
              {t}
            </option>
          ))}
        </select>
        <select
          value={diffFilter}
          onChange={(e) => setDiffFilter(e.target.value)}
          className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold"
        >
          <option value="">All Difficulties</option>
          <option value="Easy">Easy</option>
          <option value="Medium">Medium</option>
          <option value="Hard">Hard</option>
        </select>
      </div>

      {/* Table */}
      <div className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
        {loading ? (
          <div className="p-8">
            <LoadingState message="Loading questions..." />
          </div>
        ) : questions.length === 0 ? (
          <p className="p-10 text-center text-sm text-slate-500">No questions found.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-slate-500 uppercase">
                <tr>
                  <th className="px-4 py-3">Question</th>
                  <th className="px-4 py-3">Course / Chapter</th>
                  <th className="px-4 py-3">Type / Diff</th>
                  <th className="px-4 py-3">Marks</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {questions.map((q) => (
                  <tr key={q.id}>
                    <td className="px-4 py-3 max-w-md">
                      <p className="font-bold text-[#101C3A] line-clamp-2">{q.title}</p>
                      <span className="text-[10px] font-bold text-slate-500">{q.status}</span>
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-[#101C3A]">{q.course_name}</p>
                      <p className="text-slate-500">{q.chapter_name}</p>
                    </td>
                    <td className="px-4 py-3">
                      <span className="rounded bg-[#101C3A]/10 px-2 py-0.5 font-mono font-bold text-[#101C3A]">
                        {q.question_type}
                      </span>{' '}
                      <span className="text-slate-600 font-semibold">{q.difficulty}</span>
                    </td>
                    <td className="px-4 py-3 font-bold">
                      +{q.marks} / -{q.negative_marks}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => void openPreview(q.id)}
                          title="Preview"
                          className="rounded-lg border border-slate-200 p-1.5 cursor-pointer"
                        >
                          <Eye className="h-3.5 w-3.5" />
                        </button>
                        <label title="Upload Image" className="rounded-lg border border-slate-200 p-1.5 cursor-pointer">
                          <ImageIcon className="h-3.5 w-3.5" />
                          <input
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={(e) => {
                              const f = e.target.files?.[0];
                              if (f) void handleImageUpload(q.id, f);
                            }}
                          />
                        </label>
                        <button
                          type="button"
                          onClick={() => void handleDuplicate(q.id)}
                          title="Duplicate"
                          className="rounded-lg border border-slate-200 p-1.5 cursor-pointer"
                        >
                          <Copy className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDelete(q.id)}
                          title="Delete"
                          className="rounded-lg border border-red-200 p-1.5 text-[#DC3545] cursor-pointer"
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

      {/* Create Question Modal */}
      {showCreate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-extrabold text-[#101C3A]">Add Question</h2>
              <button type="button" onClick={() => setShowCreate(false)}>
                <X className="h-5 w-5 text-slate-400" />
              </button>
            </div>
            <form onSubmit={handleCreate} className="space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-bold text-[#101C3A] mb-1">Course *</label>
                  <select
                    required
                    value={form.courseId}
                    onChange={(e) => setForm({ ...form, courseId: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2"
                  >
                    {courses.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-[#101C3A] mb-1">Subject</label>
                  <select
                    value={form.subjectId}
                    onChange={(e) => setForm({ ...form, subjectId: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2"
                  >
                    <option value="">General</option>
                    {subjects.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-[#101C3A] mb-1">Chapter *</label>
                  <input
                    required
                    value={form.chapterName}
                    onChange={(e) => setForm({ ...form, chapterName: e.target.value })}
                    placeholder="e.g. Chapter 1"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block font-bold text-[#101C3A] mb-1">Type</label>
                  <select
                    value={form.questionType}
                    onChange={(e) => setForm({ ...form, questionType: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2"
                  >
                    {QUESTION_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-[#101C3A] mb-1">Difficulty</label>
                  <select
                    value={form.difficulty}
                    onChange={(e) => setForm({ ...form, difficulty: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2"
                  >
                    <option value="Easy">Easy</option>
                    <option value="Medium">Medium</option>
                    <option value="Hard">Hard</option>
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-[#101C3A] mb-1">Marks</label>
                  <input
                    type="number"
                    step="0.5"
                    min="0.5"
                    value={form.marks}
                    onChange={(e) => setForm({ ...form, marks: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block font-bold text-[#101C3A] mb-1">Negative</label>
                  <input
                    type="number"
                    step="0.25"
                    min="0"
                    value={form.negativeMarks}
                    onChange={(e) => setForm({ ...form, negativeMarks: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2"
                  />
                </div>
              </div>
              <div>
                <label className="block font-bold text-[#101C3A] mb-1">Question Title *</label>
                <textarea
                  required
                  rows={2}
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2"
                />
              </div>
              {['MCQ', 'MSQ', 'TRUE_FALSE', 'IMAGE_BASED'].includes(form.questionType) && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    value={form.optA}
                    onChange={(e) => setForm({ ...form, optA: e.target.value })}
                    placeholder="Option A"
                    className="rounded-xl border border-slate-300 px-3 py-2"
                  />
                  <input
                    value={form.optB}
                    onChange={(e) => setForm({ ...form, optB: e.target.value })}
                    placeholder="Option B"
                    className="rounded-xl border border-slate-300 px-3 py-2"
                  />
                  <input
                    value={form.optC}
                    onChange={(e) => setForm({ ...form, optC: e.target.value })}
                    placeholder="Option C"
                    className="rounded-xl border border-slate-300 px-3 py-2"
                  />
                  <input
                    value={form.optD}
                    onChange={(e) => setForm({ ...form, optD: e.target.value })}
                    placeholder="Option D"
                    className="rounded-xl border border-slate-300 px-3 py-2"
                  />
                </div>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-[#101C3A] mb-1">
                    Correct Answer (e.g. A, or A,C for MSQ, or exact text)
                  </label>
                  <input
                    value={form.correctAnswer}
                    onChange={(e) => setForm({ ...form, correctAnswer: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block font-bold text-[#101C3A] mb-1">Explanation</label>
                  <input
                    value={form.explanation}
                    onChange={(e) => setForm({ ...form, explanation: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCreate(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 font-bold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-xl bg-[#F47721] px-5 py-2 font-extrabold text-white cursor-pointer"
                >
                  {saving ? 'Saving...' : 'Save Question'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Bulk Import Modal */}
      {importOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-xl rounded-2xl bg-white p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-extrabold text-[#101C3A]">Bulk Import Questions (CSV)</h2>
              <button type="button" onClick={() => setImportOpen(false)}>
                <X className="h-5 w-5 text-slate-400" />
              </button>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={handleDownloadTemplate}
                className="inline-flex items-center gap-1 text-xs font-bold text-[#F47721] hover:underline cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                Download CSV Template (Excel)
              </button>
              <label className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1 text-xs font-bold text-[#101C3A] cursor-pointer">
                <FileUp className="h-3.5 w-3.5 text-[#F47721]" />
                Choose .CSV File
                <input
                  type="file"
                  accept=".csv,text/csv"
                  className="hidden"
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    if (f) setCsvText(await f.text());
                  }}
                />
              </label>
            </div>
            <form onSubmit={handleBulkImport} className="space-y-3 text-xs">
              <select
                required
                value={importCourseId}
                onChange={(e) => setImportCourseId(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2"
              >
                {courses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
              <textarea
                required
                rows={6}
                value={csvText}
                onChange={(e) => setCsvText(e.target.value)}
                placeholder="Paste CSV content here..."
                className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono"
              />
              {importResult && (
                <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 space-y-1">
                  <p className="font-bold text-[#16A36A]">
                    Imported: {importResult.importedCount} | Errors: {importResult.errorCount}
                  </p>
                  {importResult.errors.map((err, i) => (
                    <p key={i} className="text-[#DC3545]">
                      Row {err.row}: {err.message}
                    </p>
                  ))}
                </div>
              )}
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setImportOpen(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 font-bold"
                >
                  Close
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-[#101C3A] px-4 py-2 font-extrabold text-[#FFC928] cursor-pointer"
                >
                  Run Import
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Preview Modal */}
      {preview && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl space-y-3 text-xs">
            <div className="flex justify-between items-center">
              <span className="font-mono font-bold text-[#F47721]">
                {preview.question.question_type} • {preview.question.difficulty} • +{preview.question.marks}
              </span>
              <button type="button" onClick={() => setPreview(null)}>
                <X className="h-5 w-5 text-slate-400" />
              </button>
            </div>
            <p className="text-sm font-extrabold text-[#101C3A]">{preview.question.title}</p>
            {preview.question.image_url && (
              <img src={preview.question.image_url} alt="Question" className="max-h-48 rounded-xl border" />
            )}
            {preview.options.length > 0 && (
              <div className="space-y-1">
                {preview.options.map((o) => (
                  <div
                    key={o.option_label}
                    className={`rounded-lg border px-3 py-2 ${
                      o.is_correct ? 'border-[#16A36A] bg-[#16A36A]/10 font-bold' : 'border-slate-200'
                    }`}
                  >
                    {o.option_label}. {o.option_text}
                  </div>
                ))}
              </div>
            )}
            {preview.question.explanation && (
              <p className="rounded-lg bg-[#FFF8EB] p-2.5 text-slate-700">
                <span className="font-bold">Explanation:</span> {preview.question.explanation}
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
