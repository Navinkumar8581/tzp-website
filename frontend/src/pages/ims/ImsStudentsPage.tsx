import { FormEvent, useCallback, useEffect, useState } from 'react';
import { Camera, CreditCard, Download, Eye, FileUp, Plus, Search, X } from 'lucide-react';
import { apiRequest, formatApiError } from '../../services/apiClient';
import { ErrorBanner, LoadingState } from '../../components/common/StateViews';
import { StudentIdCardModal, IdCardStudentData } from '../../components/ims/StudentIdCardModal';
import { usePageMeta } from '../../hooks/usePageMeta';

interface StudentRow {
  id: number;
  student_id: string;
  full_name: string;
  mobile: string;
  guardian_mobile: string;
  father_guardian_name: string;
  admission_date: string;
  photo_url: string | null;
  status: 'active' | 'inactive';
  active_courses: string | null;
  active_batches: string | null;
}

interface StudentDetailData {
  student: StudentRow & {
    date_of_birth: string | null;
    gender: string | null;
    email: string | null;
    address: string;
    mother_name: string | null;
    previous_qualification: string | null;
    school_or_board: string | null;
    portal_username: string | null;
  };
  enrolments: Array<{
    id: number;
    course_name: string;
    batch_name: string;
    timing_label: string;
    enrolment_date: string;
    status: string;
  }>;
  parents: Array<{
    parent_id: number;
    parent_code: string;
    full_name: string;
    relationship: string;
    mobile: string;
  }>;
  documents: Array<{ id: number; doc_type: string; title: string; file_url: string }>;
  history: Array<{ id: number; action: string; summary: string; created_at: string }>;
}

const STANDARD_COMPUTER_COURSES = [
  'Basic Computer',
  'DCA',
  'ADCA',
  'Tally with GST',
  'Advanced Excel',
  'Web Designing',
  'DTP (Desktop Publishing)',
  'CCC (Course on Computer Concepts)',
  'Hindi & English Typing',
];

const ACADEMIC_CLASSES = Array.from({ length: 12 }, (_, i) => `Class ${i + 1}`);
const ACADEMIC_BOARDS = ['Bihar Board', 'CBSE'];

export function ImsStudentsPage() {
  const [students, setStudents] = useState<StudentRow[]>([]);
  const [courses, setCourses] = useState<Array<{ id: number; name: string; category?: string }>>([]);
  const [batches, setBatches] = useState<Array<{ id: number; course_id: number; name: string }>>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [search, setSearch] = useState('');
  const [courseFilter, setCourseFilter] = useState('');
  const [batchFilter, setBatchFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  const [showCreate, setShowCreate] = useState(false);
  const [saving, setSaving] = useState(false);
  const [createError, setCreateError] = useState('');
  const [createdNotice, setCreatedNotice] = useState('');
  const [form, setForm] = useState({
    fullName: '',
    dateOfBirth: '',
    gender: 'Male',
    mobile: '',
    email: '',
    address: '',
    fatherGuardianName: '',
    motherName: '',
    guardianMobile: '',
    schoolOrBoard: '',
    admissionDate: new Date().toISOString().slice(0, 10),
    courseTrack: '' as '' | 'computer' | 'academic',
    academicClass: 'Class 10',
    academicBoard: 'Bihar Board',
    computerCourseChoice: '',
    courseId: '',
    batchId: '',
    createPortalAccount: true,
  });

  const [detail, setDetail] = useState<StudentDetailData | null>(null);
  const [idCardStudents, setIdCardStudents] = useState<IdCardStudentData[] | null>(null);
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [bulkImportOpen, setBulkImportOpen] = useState(false);
  const [bulkCsvText, setBulkCsvText] = useState('');
  const [bulkCourseId, setBulkCourseId] = useState('');
  const [bulkBatchId, setBulkBatchId] = useState('');
  const [bulkBusy, setBulkBusy] = useState(false);
  const [bulkResult, setBulkResult] = useState<{ importedCount: number; errorCount: number; errors: Array<{ row: number; message: string }> } | null>(null);

  const downloadStudentCsvTemplate = () => {
    const header = 'full_name,father_guardian_name,guardian_mobile,mobile,address,admission_date\n';
    const sample = '"Rahul Kumar","Suresh Kumar","9876543210","9876543210","Muzaffarpur, Bihar","2026-07-01"\n';
    const blob = new Blob(['\uFEFF' + header + sample], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'tzp-students-bulk-template.csv';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleBulkStudentImport = async (e: FormEvent) => {
    e.preventDefault();
    setBulkBusy(true);
    setBulkResult(null);
    setError('');
    try {
      const lines = bulkCsvText.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
      if (lines.length < 2) {
        setError('Please provide header row and at least one student row.');
        setBulkBusy(false);
        return;
      }
      const parseLine = (line: string) => {
        const out: string[] = [];
        let cur = '';
        let inQ = false;
        for (let i = 0; i < line.length; i += 1) {
          const ch = line[i];
          if (ch === '"') inQ = !inQ;
          else if (ch === ',' && !inQ) {
            out.push(cur.trim());
            cur = '';
          } else cur += ch;
        }
        out.push(cur.trim());
        return out;
      };
      const headers = parseLine(lines[0]).map((h) => h.toLowerCase());
      const rows = lines.slice(1).map((line) => {
        const cols = parseLine(line);
        const obj: Record<string, string> = {};
        headers.forEach((h, idx) => {
          obj[h] = cols[idx] ?? '';
        });
        return obj;
      });
      const res = await apiRequest<NonNullable<typeof bulkResult>>('/ims/students/bulk-import', {
        method: 'POST',
        body: JSON.stringify({
          rows,
          courseId: bulkCourseId ? Number(bulkCourseId) : null,
          batchId: bulkBatchId ? Number(bulkBatchId) : null,
        }),
      });
      setBulkResult(res.data);
      await loadData();
    } catch (err) {
      setError(formatApiError(err, 'Bulk student import failed'));
    } finally {
      setBulkBusy(false);
    }
  };

  const handleBulkStatusUpdate = async (status: 'active' | 'inactive') => {
    if (selectedIds.length === 0) return;
    setBulkBusy(true);
    setError('');
    try {
      await apiRequest('/ims/students/bulk-update', {
        method: 'PATCH',
        body: JSON.stringify({ studentIds: selectedIds, status }),
      });
      setSelectedIds([]);
      await loadData();
    } catch (err) {
      setError(formatApiError(err, 'Bulk update failed'));
    } finally {
      setBulkBusy(false);
    }
  };

  usePageMeta('Students — TZP IMS');

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams();
      if (search.trim()) params.set('q', search.trim());
      if (courseFilter) params.set('courseId', courseFilter);
      if (batchFilter) params.set('batchId', batchFilter);
      if (statusFilter) params.set('status', statusFilter);

      const [sRes, cRes, bRes] = await Promise.all([
        apiRequest<{ students: StudentRow[] }>(`/ims/students?${params.toString()}`),
        apiRequest<{ courses: Array<{ id: number; name: string; category?: string }> }>('/ims/courses?active=true'),
        apiRequest<{ batches: Array<{ id: number; course_id: number; name: string }> }>(
          '/ims/batches?status=active'
        ),
      ]);
      setStudents(sRes.data.students);
      setCourses(cRes.data.courses);
      setBatches(bRes.data.batches);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load students');
    } finally {
      setLoading(false);
    }
  }, [search, courseFilter, batchFilter, statusFilter]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const openDetail = async (id: number) => {
    try {
      const res = await apiRequest<StudentDetailData>(`/ims/students/${id}`);
      setDetail(res.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load student profile');
    }
  };

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setCreateError('');
    setError('');
    setCreatedNotice('');
    try {
      const computedSchoolOrBoard =
        form.courseTrack === 'academic'
          ? `${form.academicClass} — ${form.academicBoard}`
          : form.schoolOrBoard;
      const computedQualification =
        form.courseTrack === 'computer' && form.computerCourseChoice
          ? form.computerCourseChoice
          : undefined;

      const res = await apiRequest<{
        studentId: string;
        portalUsername: string | null;
        generatedTempPassword: string | null;
      }>('/ims/students', {
        method: 'POST',
        body: JSON.stringify({
          fullName: form.fullName,
          dateOfBirth: form.dateOfBirth,
          gender: form.gender,
          mobile: form.mobile,
          email: form.email,
          address: form.address,
          fatherGuardianName: form.fatherGuardianName,
          motherName: form.motherName,
          guardianMobile: form.guardianMobile,
          schoolOrBoard: computedSchoolOrBoard,
          previousQualification: computedQualification,
          admissionDate: form.admissionDate,
          courseId: form.courseId ? Number(form.courseId) : null,
          batchId: form.batchId ? Number(form.batchId) : null,
          createPortalAccount: form.createPortalAccount,
        }),
      });
      setShowCreate(false);
      setCreatedNotice(
        `Student ${res.data.studentId} created.${
          res.data.portalUsername
            ? ` Portal Login: ${res.data.portalUsername} | Temp Password: ${res.data.generatedTempPassword}`
            : ''
        }`
      );
      await loadData();
    } catch (err) {
      setCreateError(formatApiError(err, 'Failed to create student'));
    } finally {
      setSaving(false);
    }
  };

  const toggleStatus = async (s: StudentRow) => {
    try {
      await apiRequest(`/ims/students/${s.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: s.status === 'active' ? 'inactive' : 'active' }),
      });
      await loadData();
      if (detail?.student.id === s.id) await openDetail(s.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update status');
    }
  };

  const handlePhotoUpload = async (studentId: number, file: File) => {
    const fd = new FormData();
    fd.append('photo', file);
    try {
      await apiRequest(`/ims/students/${studentId}/photo`, { method: 'POST', body: fd });
      await loadData();
      await openDetail(studentId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to upload photo');
    }
  };

  const handleDocUpload = async (studentId: number, file: File) => {
    const fd = new FormData();
    fd.append('document', file);
    fd.append('docType', 'Admission Document');
    fd.append('title', file.name);
    try {
      await apiRequest(`/ims/students/${studentId}/documents`, { method: 'POST', body: fd });
      await openDetail(studentId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to upload document');
    }
  };

  const computerCoursesFromDb = courses.filter(
    (c) => c.category === 'computer_course' || c.category === 'professional_training'
  );
  const academicCoursesFromDb = courses.filter(
    (c) => c.category === 'academic_coaching' || !c.category
  );

  const filteredBatchesForCreate = form.courseId
    ? batches.filter((b) => b.course_id === Number(form.courseId))
    : batches;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-extrabold text-[#101C3A]">Student Management</h1>
          <p className="text-sm text-slate-600">
            Register students with auto TZP-STU IDs, manage photos, documents, courses, and batches.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {students.length > 0 && (
            <button
              type="button"
              onClick={() => setIdCardStudents(students)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#101C3A] bg-white hover:bg-slate-50 px-4 py-2.5 text-xs font-extrabold text-[#101C3A] shadow-sm cursor-pointer"
            >
              <CreditCard className="h-4 w-4 text-[#F47721]" />
              Print ID Cards ({students.length})
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setBulkResult(null);
              setBulkImportOpen(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#101C3A] px-4 py-2.5 text-xs font-extrabold text-[#FFC928] shadow-sm cursor-pointer"
          >
            <FileUp className="h-4 w-4" />
            Bulk Import (Excel/CSV)
          </button>
          <button
            type="button"
            onClick={() => setShowCreate(true)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#F47721] hover:bg-[#D94506] px-4 py-2.5 text-xs font-extrabold text-white shadow-sm cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            Add Student
          </button>
        </div>
      </div>

      {error && <ErrorBanner message={error} />}
      {createdNotice && (
        <div className="rounded-xl border border-[#16A36A]/40 bg-[#16A36A]/10 px-4 py-3 text-xs font-bold text-[#101C3A]">
          {createdNotice}
        </div>
      )}

      {/* Search & Filters */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 rounded-2xl border border-slate-200 bg-white p-4">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Name, TZP-STU ID, mobile..."
            className="w-full rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-3 py-2 text-sm"
          />
        </div>
        <select
          value={courseFilter}
          onChange={(e) => setCourseFilter(e.target.value)}
          className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-semibold"
        >
          <option value="">All Courses</option>
          {courses.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        <select
          value={batchFilter}
          onChange={(e) => setBatchFilter(e.target.value)}
          className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-semibold"
        >
          <option value="">All Batches</option>
          {batches.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name}
            </option>
          ))}
        </select>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-semibold"
        >
          <option value="">All Status</option>
          <option value="active">Active</option>
          <option value="inactive">Inactive</option>
        </select>
      </div>

      {/* Bulk Selection Bar */}
      {selectedIds.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#101C3A]/20 bg-[#FFF8EB] px-4 py-2.5 text-xs">
          <span className="font-extrabold text-[#101C3A]">{selectedIds.length} students selected</span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={bulkBusy}
              onClick={() => void handleBulkStatusUpdate('active')}
              className="rounded-lg bg-[#16A36A] px-3 py-1.5 font-bold text-white cursor-pointer"
            >
              Mark Active
            </button>
            <button
              type="button"
              disabled={bulkBusy}
              onClick={() => void handleBulkStatusUpdate('inactive')}
              className="rounded-lg bg-[#DC3545] px-3 py-1.5 font-bold text-white cursor-pointer"
            >
              Mark Inactive
            </button>
            <button
              type="button"
              onClick={() => setSelectedIds([])}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-bold text-slate-600 cursor-pointer"
            >
              Clear
            </button>
          </div>
        </div>
      )}

      {/* Table */}
      <div className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
        {loading ? (
          <div className="p-8">
            <LoadingState message="Loading students..." />
          </div>
        ) : students.length === 0 ? (
          <p className="p-10 text-center text-sm text-slate-500">No students found.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-3 py-3 w-8">
                    <input
                      type="checkbox"
                      checked={students.length > 0 && selectedIds.length === students.length}
                      onChange={(e) => setSelectedIds(e.target.checked ? students.map((st) => st.id) : [])}
                      className="accent-[#F47721]"
                    />
                  </th>
                  <th className="px-4 py-3">Student ID</th>
                  <th className="px-4 py-3">Name &amp; Guardian</th>
                  <th className="px-4 py-3">Mobile</th>
                  <th className="px-4 py-3">Courses / Batches</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {students.map((s) => (
                  <tr key={s.id} className="hover:bg-slate-50/70">
                    <td className="px-3 py-3">
                      <input
                        type="checkbox"
                        checked={selectedIds.includes(s.id)}
                        onChange={(e) =>
                          setSelectedIds((prev) =>
                            e.target.checked ? [...prev, s.id] : prev.filter((id) => id !== s.id)
                          )
                        }
                        className="accent-[#F47721]"
                      />
                    </td>
                    <td className="px-4 py-3 font-mono text-xs font-bold text-[#F47721]">
                      {s.student_id}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-bold text-[#101C3A]">{s.full_name}</p>
                      <p className="text-xs text-slate-500">C/O {s.father_guardian_name}</p>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">{s.mobile}</td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      <p className="font-semibold text-[#101C3A]">{s.active_courses || 'Not enrolled'}</p>
                      <p>{s.active_batches || ''}</p>
                    </td>
                    <td className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() => void toggleStatus(s)}
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold cursor-pointer ${
                          s.status === 'active'
                            ? 'bg-[#16A36A]/15 text-[#16A36A]'
                            : 'bg-slate-200 text-slate-600'
                        }`}
                      >
                        {s.status}
                      </button>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setIdCardStudents([s])}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-bold text-[#101C3A] hover:border-[#F47721] cursor-pointer"
                        >
                          <CreditCard className="h-3.5 w-3.5 text-[#F47721]" />
                          ID Card
                        </button>
                        <button
                          type="button"
                          onClick={() => void openDetail(s.id)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-bold text-[#101C3A] hover:border-[#F47721] cursor-pointer"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          Profile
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

      {/* Create Student Modal */}
      {showCreate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-extrabold text-[#101C3A]">New Student Registration</h2>
              <button type="button" onClick={() => setShowCreate(false)}>
                <X className="h-5 w-5 text-slate-400" />
              </button>
            </div>
            <form onSubmit={handleCreate} className="space-y-3">
              {createError && <ErrorBanner message={createError} />}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-[#101C3A] mb-1">Full Name *</label>
                  <input
                    required
                    value={form.fullName}
                    onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#101C3A] mb-1">Admission Date *</label>
                  <input
                    type="date"
                    required
                    value={form.admissionDate}
                    onChange={(e) => setForm({ ...form, admissionDate: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold text-[#101C3A] mb-1">Student Mobile (Optional)</label>
                  <input
                    type="tel"
                    pattern="[0-9+\-\s]{7,20}"
                    title="Enter 7 to 20 digits only"
                    value={form.mobile}
                    placeholder="Optional (digits only)"
                    onChange={(e) => setForm({ ...form, mobile: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#101C3A] mb-1">Date of Birth</label>
                  <input
                    type="date"
                    value={form.dateOfBirth}
                    onChange={(e) => setForm({ ...form, dateOfBirth: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#101C3A] mb-1">Gender</label>
                  <select
                    value={form.gender}
                    onChange={(e) => setForm({ ...form, gender: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  >
                    <option value="Male">Male</option>
                    <option value="Female">Female</option>
                    <option value="Other">Other</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-[#101C3A] mb-1">Father / Guardian Name *</label>
                  <input
                    required
                    value={form.fatherGuardianName}
                    onChange={(e) => setForm({ ...form, fatherGuardianName: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#101C3A] mb-1">Guardian Mobile *</label>
                  <input
                    type="tel"
                    required
                    pattern="[0-9+\-\s]{7,20}"
                    title="Enter a valid 7 to 20 digit mobile number"
                    placeholder="10-digit mobile number"
                    value={form.guardianMobile}
                    onChange={(e) => setForm({ ...form, guardianMobile: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-bold text-[#101C3A] mb-1">Address *</label>
                <input
                  required
                  value={form.address}
                  onChange={(e) => setForm({ ...form, address: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              {/* Course Selection: Separate Computer Course & Academic (Class 1-12) */}
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-3">
                <div>
                  <label className="block text-xs font-bold text-[#101C3A] mb-1.5">
                    Select Course Category (Optional)
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setForm({ ...form, courseTrack: 'computer', courseId: '', batchId: '', computerCourseChoice: '' })
                      }
                      className={`rounded-lg px-2.5 py-2 text-xs font-bold border transition-colors cursor-pointer ${
                        form.courseTrack === 'computer'
                          ? 'bg-[#101C3A] text-[#FFC928] border-[#101C3A]'
                          : 'bg-white text-[#101C3A] border-slate-300 hover:border-[#F4510B]'
                      }`}
                    >
                      Computer Course
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setForm({ ...form, courseTrack: 'academic', courseId: '', batchId: '', computerCourseChoice: '' })
                      }
                      className={`rounded-lg px-2.5 py-2 text-xs font-bold border transition-colors cursor-pointer ${
                        form.courseTrack === 'academic'
                          ? 'bg-[#F4510B] text-white border-[#F4510B]'
                          : 'bg-white text-[#101C3A] border-slate-300 hover:border-[#F4510B]'
                      }`}
                    >
                      Academic (1–12)
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setForm({ ...form, courseTrack: '', courseId: '', batchId: '', computerCourseChoice: '' })
                      }
                      className={`rounded-lg px-2.5 py-2 text-xs font-bold border transition-colors cursor-pointer ${
                        form.courseTrack === ''
                          ? 'bg-slate-200 text-[#101C3A] border-slate-400'
                          : 'bg-white text-slate-600 border-slate-300'
                      }`}
                    >
                      None / Later
                    </button>
                  </div>
                </div>

                {form.courseTrack === 'computer' && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-[#101C3A] mb-1">
                        Computer Course (9 Options)
                      </label>
                      <select
                        value={form.computerCourseChoice}
                        onChange={(e) => {
                          const label = e.target.value;
                          const matched = computerCoursesFromDb.find(
                            (c) => c.name.toLowerCase() === label.toLowerCase()
                          );
                          setForm({
                            ...form,
                            computerCourseChoice: label,
                            courseId: matched ? String(matched.id) : '',
                            batchId: '',
                          });
                        }}
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                      >
                        <option value="">Choose Computer Course</option>
                        {Array.from(
                          new Set([
                            ...computerCoursesFromDb.map((c) => c.name),
                            ...STANDARD_COMPUTER_COURSES,
                          ])
                        )
                          .slice(0, 9)
                          .map((name) => (
                            <option key={name} value={name}>
                              {name}
                            </option>
                          ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-[#101C3A] mb-1">Initial Batch</label>
                      <select
                        value={form.batchId}
                        onChange={(e) => setForm({ ...form, batchId: e.target.value })}
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                      >
                        <option value="">Select Batch (Optional)</option>
                        {filteredBatchesForCreate.map((b) => (
                          <option key={b.id} value={b.id}>
                            {b.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                )}

                {form.courseTrack === 'academic' && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-[#101C3A] mb-1">Class (1 to 12)</label>
                      <select
                        value={form.academicClass}
                        onChange={(e) => setForm({ ...form, academicClass: e.target.value })}
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                      >
                        {ACADEMIC_CLASSES.map((cls) => (
                          <option key={cls} value={cls}>
                            {cls}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-[#101C3A] mb-1">Board</label>
                      <select
                        value={form.academicBoard}
                        onChange={(e) => setForm({ ...form, academicBoard: e.target.value })}
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                      >
                        {ACADEMIC_BOARDS.map((bd) => (
                          <option key={bd} value={bd}>
                            {bd}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-[#101C3A] mb-1">Academic Course (Batch Link)</label>
                      <select
                        value={form.courseId}
                        onChange={(e) => setForm({ ...form, courseId: e.target.value, batchId: '' })}
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                      >
                        <option value="">Select Course (Optional)</option>
                        {academicCoursesFromDb.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-[#101C3A] mb-1">Initial Batch</label>
                      <select
                        value={form.batchId}
                        onChange={(e) => setForm({ ...form, batchId: e.target.value })}
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                      >
                        <option value="">Select Batch (Optional)</option>
                        {filteredBatchesForCreate.map((b) => (
                          <option key={b.id} value={b.id}>
                            {b.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                )}
              </div>
              <label className="flex items-center gap-2 text-xs font-bold text-[#101C3A]">
                <input
                  type="checkbox"
                  checked={form.createPortalAccount}
                  onChange={(e) => setForm({ ...form, createPortalAccount: e.target.checked })}
                  className="accent-[#F47721]"
                />
                Create Student Portal Login Account automatically
              </label>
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
                  {saving ? 'Registering...' : 'Register Student'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Student Detail Modal */}
      {detail && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-3xl max-h-[90vh] flex flex-col rounded-2xl bg-white shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <div className="flex items-center gap-3">
                <label className="relative cursor-pointer">
                  {detail.student.photo_url ? (
                    <img
                      src={detail.student.photo_url}
                      alt={detail.student.full_name}
                      className="h-12 w-12 rounded-xl object-cover border"
                    />
                  ) : (
                    <div className="h-12 w-12 rounded-xl bg-[#101C3A] text-[#FFC928] flex items-center justify-center font-extrabold">
                      {detail.student.full_name.slice(0, 2).toUpperCase()}
                    </div>
                  )}
                  <span className="absolute -bottom-1 -right-1 rounded-full bg-[#F47721] p-1 text-white">
                    <Camera className="h-3 w-3" />
                  </span>
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) void handlePhotoUpload(detail.student.id, f);
                    }}
                  />
                </label>
                <div>
                  <h2 className="text-lg font-extrabold text-[#101C3A]">{detail.student.full_name}</h2>
                  <p className="font-mono text-xs font-bold text-[#F47721]">
                    {detail.student.student_id}
                    {detail.student.portal_username && ` • @${detail.student.portal_username}`}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setIdCardStudents([
                      {
                        ...detail.student,
                        active_courses:
                          detail.enrolments.map((e) => e.course_name).join(', ') ||
                          detail.student.active_courses,
                        active_batches:
                          detail.enrolments.map((e) => e.batch_name).join(', ') ||
                          detail.student.active_batches,
                      },
                    ])
                  }
                  className="inline-flex items-center gap-1 rounded-lg bg-[#101C3A] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#1E2E54] cursor-pointer"
                >
                  <CreditCard className="h-3.5 w-3.5 text-[#FFC928]" />
                  ID Card
                </button>
                <button type="button" onClick={() => setDetail(null)}>
                  <X className="h-5 w-5 text-slate-400" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-5 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 rounded-xl border border-slate-200 p-4">
                <div>
                  <p><span className="font-bold">Mobile:</span> {detail.student.mobile}</p>
                  <p><span className="font-bold">Father/Guardian:</span> {detail.student.father_guardian_name} ({detail.student.guardian_mobile})</p>
                  <p><span className="font-bold">Address:</span> {detail.student.address}</p>
                </div>
                <div>
                  <p><span className="font-bold">Admission Date:</span> {String(detail.student.admission_date).slice(0, 10)}</p>
                  <p><span className="font-bold">Status:</span> {detail.student.status}</p>
                  <p><span className="font-bold">Linked Guardians:</span> {detail.parents.map((p) => `${p.full_name} (${p.relationship})`).join(', ') || 'None'}</p>
                </div>
              </div>

              <div>
                <h3 className="text-sm font-extrabold text-[#101C3A] mb-2">Enrolments</h3>
                {detail.enrolments.length === 0 ? (
                  <p className="text-slate-500">No enrolments yet.</p>
                ) : (
                  <div className="space-y-2">
                    {detail.enrolments.map((e) => (
                      <div key={e.id} className="flex justify-between rounded-xl border border-slate-200 p-3">
                        <div>
                          <p className="font-bold text-[#101C3A]">{e.course_name} — {e.batch_name}</p>
                          <p className="text-slate-500">{e.timing_label}</p>
                        </div>
                        <span className="rounded-full bg-[#16A36A]/15 px-2.5 py-1 font-bold text-[#16A36A] h-fit">
                          {e.status}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <div className="flex items-center justify-between mb-2">
                  <h3 className="text-sm font-extrabold text-[#101C3A]">Documents</h3>
                  <label className="inline-flex items-center gap-1 rounded-lg bg-[#101C3A] px-3 py-1.5 font-bold text-white cursor-pointer">
                    <FileUp className="h-3.5 w-3.5 text-[#FFC928]" />
                    Upload PDF
                    <input
                      type="file"
                      accept=".pdf"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) void handleDocUpload(detail.student.id, f);
                      }}
                    />
                  </label>
                </div>
                {detail.documents.length === 0 ? (
                  <p className="text-slate-500">No documents uploaded.</p>
                ) : (
                  <div className="space-y-1.5">
                    {detail.documents.map((d) => (
                      <a
                        key={d.id}
                        href={d.file_url}
                        target="_blank"
                        rel="noreferrer"
                        className="block rounded-lg border border-slate-200 px-3 py-2 font-bold text-[#F47721] hover:underline"
                      >
                        {d.title} ({d.doc_type})
                      </a>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <h3 className="text-sm font-extrabold text-[#101C3A] mb-2">Profile History</h3>
                <div className="space-y-1.5">
                  {detail.history.map((h) => (
                    <div key={h.id} className="rounded-lg bg-slate-50 px-3 py-2 flex justify-between">
                      <span><span className="font-bold">{h.action}:</span> {h.summary}</span>
                      <span className="text-slate-400">{new Date(h.created_at).toLocaleDateString()}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
      {idCardStudents && (
        <StudentIdCardModal
          students={idCardStudents}
          onClose={() => setIdCardStudents(null)}
        />
      )}

      {/* Bulk Import Students Modal */}
      {bulkImportOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-xl rounded-2xl bg-white p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-extrabold text-[#101C3A]">Bulk Import Students (Excel / CSV)</h2>
              <button type="button" onClick={() => setBulkImportOpen(false)}>
                <X className="h-5 w-5 text-slate-400" />
              </button>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={downloadStudentCsvTemplate}
                className="inline-flex items-center gap-1 text-xs font-bold text-[#F47721] hover:underline cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                Download Excel/CSV Template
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
                    if (f) setBulkCsvText(await f.text());
                  }}
                />
              </label>
            </div>
            <form onSubmit={handleBulkStudentImport} className="space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <select
                  value={bulkCourseId}
                  onChange={(e) => {
                    setBulkCourseId(e.target.value);
                    setBulkBatchId('');
                  }}
                  className="rounded-xl border border-slate-300 px-3 py-2"
                >
                  <option value="">Optional Course</option>
                  {courses.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
                <select
                  value={bulkBatchId}
                  onChange={(e) => setBulkBatchId(e.target.value)}
                  className="rounded-xl border border-slate-300 px-3 py-2"
                >
                  <option value="">Optional Batch</option>
                  {batches
                    .filter((b) => !bulkCourseId || b.course_id === Number(bulkCourseId))
                    .map((b) => (
                      <option key={b.id} value={b.id}>{b.name}</option>
                    ))}
                </select>
              </div>
              <textarea
                required
                rows={6}
                value={bulkCsvText}
                onChange={(e) => setBulkCsvText(e.target.value)}
                placeholder="Paste CSV rows here or choose a .csv file above..."
                className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono"
              />
              {bulkResult && (
                <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 space-y-1">
                  <p className="font-bold text-[#16A36A]">
                    Imported: {bulkResult.importedCount} | Errors: {bulkResult.errorCount}
                  </p>
                  {bulkResult.errors.map((err, i) => (
                    <p key={i} className="text-[#DC3545]">Row {err.row}: {err.message}</p>
                  ))}
                </div>
              )}
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setBulkImportOpen(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 font-bold"
                >
                  Close
                </button>
                <button
                  type="submit"
                  disabled={bulkBusy}
                  className="rounded-xl bg-[#F47721] px-4 py-2 font-extrabold text-white cursor-pointer"
                >
                  {bulkBusy ? 'Importing...' : 'Run Bulk Import'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
