import { FormEvent, useCallback, useEffect, useState } from 'react';
import { ArrowRightLeft, Pencil, Plus, Trash2, UserPlus, Users, X } from 'lucide-react';
import { apiRequest, formatApiError } from '../../services/apiClient';
import { ErrorBanner, LoadingState } from '../../components/common/StateViews';
import { usePageMeta } from '../../hooks/usePageMeta';

interface BatchRow {
  id: number;
  course_id: number;
  course_name: string;
  batch_code: string;
  name: string;
  timing_label: string;
  days_of_week: string;
  start_date: string;
  end_date: string | null;
  capacity: number;
  status: 'upcoming' | 'active' | 'completed' | 'inactive';
  enrolled_count: number;
  teacher_names: string | null;
}

interface CourseOption {
  id: number;
  name: string;
  category?: string;
}

interface TeacherOption {
  id: number;
  teacher_code: string;
  full_name: string;
}

interface StudentOption {
  id: number;
  student_id: string;
  full_name: string;
}

interface BatchStudent {
  enrolment_id: number;
  student_db_id: number;
  student_id: string;
  full_name: string;
  mobile: string;
  enrolment_date: string;
}

export function ImsBatchesPage() {
  const [batches, setBatches] = useState<BatchRow[]>([]);
  const [courses, setCourses] = useState<CourseOption[]>([]);
  const [teachers, setTeachers] = useState<TeacherOption[]>([]);
  const [allStudents, setAllStudents] = useState<StudentOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Create/Edit Batch
  const [showCreate, setShowCreate] = useState(false);
  const [editingBatch, setEditingBatch] = useState<BatchRow | null>(null);
  const [courseCategoryFilter, setCourseCategoryFilter] = useState<'all' | 'computer' | 'academic'>('all');
  const [boardFilter, setBoardFilter] = useState<'all' | 'CBSE' | 'Bihar Board'>('all');
  const [modalError, setModalError] = useState('');
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    courseId: '',
    name: '',
    timingLabel: '',
    daysOfWeek: 'Mon-Sat',
    startDate: new Date().toISOString().slice(0, 10),
    endDate: '',
    capacity: '40',
    status: 'active',
  });

  // Batch Detail Drawer (Students + Teachers + Enrol + Transfer)
  const [selectedBatch, setSelectedBatch] = useState<BatchRow | null>(null);
  const [batchStudents, setBatchStudents] = useState<BatchStudent[]>([]);
  const [batchTeachers, setBatchTeachers] = useState<
    Array<{ assignment_id: number; full_name: string; teacher_code: string; subject_name: string | null }>
  >([]);
  const [assignTeacherId, setAssignTeacherId] = useState('');
  const [enrolStudentId, setEnrolStudentId] = useState('');
  const [transferTarget, setTransferTarget] = useState<BatchStudent | null>(null);
  const [targetBatchId, setTargetBatchId] = useState('');

  usePageMeta('Batches & Enrolments — TZP IMS');

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [bRes, cRes, tRes, sRes] = await Promise.all([
        apiRequest<{ batches: BatchRow[] }>('/ims/batches'),
        apiRequest<{ courses: CourseOption[] }>('/ims/courses?active=true'),
        apiRequest<{ teachers: TeacherOption[] }>('/ims/teachers'),
        apiRequest<{ students: StudentOption[] }>('/ims/students?status=active'),
      ]);
      setBatches(bRes.data.batches);
      setCourses(cRes.data.courses);
      setTeachers(tRes.data.teachers);
      setAllStudents(sRes.data.students);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load batches');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const openBatchDetails = async (b: BatchRow) => {
    setSelectedBatch(b);
    try {
      const res = await apiRequest<{
        teachers: Array<{
          assignment_id: number;
          full_name: string;
          teacher_code: string;
          subject_name: string | null;
        }>;
        students: BatchStudent[];
      }>(`/ims/batches/${b.id}/students`);
      setBatchTeachers(res.data.teachers);
      setBatchStudents(res.data.students);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load batch details');
    }
  };

  const openCreateModal = () => {
    setEditingBatch(null);
    setModalError('');
    setCourseCategoryFilter('all');
    setBoardFilter('all');
    setForm({
      courseId: '',
      name: '',
      timingLabel: '',
      daysOfWeek: 'Mon-Sat',
      startDate: new Date().toISOString().slice(0, 10),
      endDate: '',
      capacity: '40',
      status: 'active',
    });
    setShowCreate(true);
  };

  const openEditModal = (b: BatchRow) => {
    setEditingBatch(b);
    setModalError('');
    setCourseCategoryFilter('all');
    setBoardFilter('all');
    setForm({
      courseId: String(b.course_id),
      name: b.name,
      timingLabel: b.timing_label,
      daysOfWeek: b.days_of_week,
      startDate: String(b.start_date).slice(0, 10),
      endDate: b.end_date ? String(b.end_date).slice(0, 10) : '',
      capacity: String(b.capacity),
      status: b.status,
    });
    setShowCreate(true);
  };

  const handleDeleteBatch = async (b: BatchRow) => {
    if (!window.confirm(`Delete batch "${b.name}" (${b.batch_code})?`)) return;
    setError('');
    try {
      await apiRequest(`/ims/batches/${b.id}`, { method: 'DELETE' });
      await loadData();
    } catch (err) {
      setError(formatApiError(err, 'Failed to delete batch'));
    }
  };

  const handleCreateBatch = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setModalError('');
    setError('');
    try {
      const payload = {
        courseId: Number(form.courseId),
        name: form.name.trim(),
        timingLabel: form.timingLabel.trim(),
        daysOfWeek: form.daysOfWeek.trim(),
        startDate: form.startDate,
        endDate: form.endDate || null,
        capacity: Number(form.capacity) || 40,
        status: form.status,
      };
      if (editingBatch) {
        await apiRequest(`/ims/batches/${editingBatch.id}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
      } else {
        await apiRequest('/ims/batches', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
      }
      setShowCreate(false);
      setEditingBatch(null);
      await loadData();
    } catch (err) {
      setModalError(formatApiError(err, editingBatch ? 'Failed to update batch' : 'Failed to create batch'));
    } finally {
      setSaving(false);
    }
  };

  const handleAssignTeacher = async () => {
    if (!selectedBatch || !assignTeacherId) return;
    try {
      await apiRequest(`/ims/batches/${selectedBatch.id}/teachers`, {
        method: 'POST',
        body: JSON.stringify({ teacherId: Number(assignTeacherId), isPrimary: true }),
      });
      setAssignTeacherId('');
      await openBatchDetails(selectedBatch);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to assign teacher');
    }
  };

  const handleEnrolStudent = async () => {
    if (!selectedBatch || !enrolStudentId) return;
    try {
      await apiRequest('/ims/enrolments', {
        method: 'POST',
        body: JSON.stringify({
          studentId: Number(enrolStudentId),
          courseId: selectedBatch.course_id,
          batchId: selectedBatch.id,
        }),
      });
      setEnrolStudentId('');
      await openBatchDetails(selectedBatch);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to enrol student');
    }
  };

  const handleTransfer = async (e: FormEvent) => {
    e.preventDefault();
    if (!transferTarget || !targetBatchId || !selectedBatch) return;
    try {
      await apiRequest(`/ims/enrolments/${transferTarget.enrolment_id}/transfer`, {
        method: 'POST',
        body: JSON.stringify({ targetBatchId: Number(targetBatchId) }),
      });
      setTransferTarget(null);
      setTargetBatchId('');
      await openBatchDetails(selectedBatch);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to transfer student');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-extrabold text-[#101C3A]">Batch Management</h1>
          <p className="text-sm text-slate-600">
            Create batches, assign teachers, enrol students, and transfer between batches.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#F47721] hover:bg-[#D94506] px-4 py-2.5 text-xs font-extrabold text-white shadow-sm cursor-pointer"
        >
          <Plus className="h-4 w-4" />
          Create Batch
        </button>
      </div>

      {error && <ErrorBanner message={error} />}

      {loading ? (
        <LoadingState message="Loading batches..." />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {batches.map((b) => (
            <div
              key={b.id}
              className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[11px] font-bold text-[#F47721]">{b.batch_code}</span>
                  <span className="rounded-full bg-[#16A36A]/15 px-2.5 py-0.5 text-[10px] font-extrabold uppercase text-[#16A36A]">
                    {b.status}
                  </span>
                </div>
                <h2 className="mt-1.5 text-base font-extrabold text-[#101C3A]">{b.name}</h2>
                <p className="text-xs font-bold text-slate-600">{b.course_name}</p>
                <p className="mt-1 text-xs text-slate-500">
                  {b.timing_label} • {b.days_of_week}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Teachers: {b.teacher_names || 'Unassigned'}
                </p>
              </div>

              <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-[#101C3A]">
                  {b.enrolled_count} / {b.capacity} Students
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => openEditModal(b)}
                    title="Edit Batch"
                    className="rounded-lg border border-slate-200 p-1.5 text-[#101C3A] hover:border-[#F4510B] hover:text-[#F4510B] cursor-pointer"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDeleteBatch(b)}
                    title="Delete Batch"
                    className="rounded-lg border border-slate-200 p-1.5 text-red-600 hover:bg-red-50 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void openBatchDetails(b)}
                    className="inline-flex items-center gap-1 rounded-lg bg-[#101C3A] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#172850] cursor-pointer"
                  >
                    <Users className="h-3.5 w-3.5 text-[#FFC928]" />
                    Manage
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Create Batch Modal */}
      {showCreate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-extrabold text-[#101C3A]">
                {editingBatch ? `Edit Batch (${editingBatch.batch_code})` : 'Create Batch'}
              </h2>
              <button type="button" onClick={() => setShowCreate(false)}>
                <X className="h-5 w-5 text-slate-400" />
              </button>
            </div>
            <form onSubmit={handleCreateBatch} className="space-y-3">
              {modalError && <ErrorBanner message={modalError} />}
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setCourseCategoryFilter('computer');
                    setBoardFilter('all');
                  }}
                  className={`rounded-lg px-2 py-1.5 text-xs font-bold border cursor-pointer ${
                    courseCategoryFilter === 'computer'
                      ? 'bg-[#101C3A] text-[#FFC928] border-[#101C3A]'
                      : 'bg-white text-[#101C3A] border-slate-300'
                  }`}
                >
                  Computer Courses
                </button>
                <button
                  type="button"
                  onClick={() => setCourseCategoryFilter('academic')}
                  className={`rounded-lg px-2 py-1.5 text-xs font-bold border cursor-pointer ${
                    courseCategoryFilter === 'academic'
                      ? 'bg-[#F4510B] text-white border-[#F4510B]'
                      : 'bg-white text-[#101C3A] border-slate-300'
                  }`}
                >
                  Coaching Classes
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setCourseCategoryFilter('all');
                    setBoardFilter('all');
                  }}
                  className={`rounded-lg px-2 py-1.5 text-xs font-bold border cursor-pointer ${
                    courseCategoryFilter === 'all'
                      ? 'bg-slate-200 text-[#101C3A] border-slate-400'
                      : 'bg-white text-slate-600 border-slate-300'
                  }`}
                >
                  All Courses
                </button>
              </div>
              {courseCategoryFilter === 'academic' && (
                <div className="flex gap-2">
                  {(['all', 'CBSE', 'Bihar Board'] as const).map((bd) => (
                    <button
                      key={bd}
                      type="button"
                      onClick={() => setBoardFilter(bd)}
                      className={`rounded-lg px-3 py-1 text-[11px] font-bold border cursor-pointer ${
                        boardFilter === bd
                          ? 'bg-[#FFC928] text-[#101C3A] border-[#FFC928]'
                          : 'bg-white text-slate-600 border-slate-300'
                      }`}
                    >
                      {bd === 'all' ? 'All Boards' : bd}
                    </button>
                  ))}
                </div>
              )}
              <div>
                <label className="block text-xs font-bold text-[#101C3A] mb-1">Course *</label>
                <select
                  required
                  value={form.courseId}
                  onChange={(e) => setForm({ ...form, courseId: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value="">Select Course</option>
                  {courses
                    .filter((c) => {
                      if (courseCategoryFilter === 'computer') {
                        return c.category === 'computer_course' || c.category === 'professional_training';
                      }
                      if (courseCategoryFilter === 'academic') {
                        if (c.category !== 'academic_coaching') return false;
                        if (boardFilter !== 'all') {
                          return c.name.toLowerCase().includes(boardFilter.toLowerCase());
                        }
                        return true;
                      }
                      return true;
                    })
                    .map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                </select>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-[#101C3A] mb-1">Batch Name *</label>
                  <input
                    required
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    placeholder="e.g. Morning Batch A"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#101C3A] mb-1">Class Timing *</label>
                  <input
                    required
                    value={form.timingLabel}
                    onChange={(e) => setForm({ ...form, timingLabel: e.target.value })}
                    placeholder="e.g. 07:00 AM - 08:30 AM"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold text-[#101C3A] mb-1">Start Date *</label>
                  <input
                    type="date"
                    required
                    value={form.startDate}
                    onChange={(e) => setForm({ ...form, startDate: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#101C3A] mb-1">End Date</label>
                  <input
                    type="date"
                    value={form.endDate}
                    onChange={(e) => setForm({ ...form, endDate: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#101C3A] mb-1">Capacity</label>
                  <input
                    type="number"
                    min="1"
                    value={form.capacity}
                    onChange={(e) => setForm({ ...form, capacity: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCreate(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-600"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-xl bg-[#F47721] px-5 py-2 text-xs font-extrabold text-white cursor-pointer"
                >
                  {saving ? 'Creating...' : 'Create Batch'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Batch Detail / Enrol / Transfer Modal */}
      {selectedBatch && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-3xl max-h-[88vh] flex flex-col rounded-2xl bg-white shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <div>
                <h2 className="text-lg font-extrabold text-[#101C3A]">
                  {selectedBatch.name} ({selectedBatch.batch_code})
                </h2>
                <p className="text-xs text-slate-500">
                  {selectedBatch.course_name} • {selectedBatch.timing_label}
                </p>
              </div>
              <button type="button" onClick={() => setSelectedBatch(null)}>
                <X className="h-5 w-5 text-slate-400" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-6">
              {/* Assign Teacher */}
              <div className="rounded-xl border border-slate-200 p-4 space-y-3">
                <h3 className="text-sm font-extrabold text-[#101C3A]">Assigned Teachers</h3>
                <div className="flex flex-wrap gap-2">
                  {batchTeachers.map((bt) => (
                    <span
                      key={bt.assignment_id}
                      className="rounded-lg bg-[#101C3A] px-3 py-1 text-xs font-bold text-white"
                    >
                      {bt.full_name} ({bt.teacher_code})
                    </span>
                  ))}
                  {batchTeachers.length === 0 && (
                    <span className="text-xs text-slate-500">No teachers assigned yet.</span>
                  )}
                </div>
                <div className="flex gap-2">
                  <select
                    value={assignTeacherId}
                    onChange={(e) => setAssignTeacherId(e.target.value)}
                    className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-xs"
                  >
                    <option value="">Select Teacher to Assign</option>
                    {teachers.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.full_name} ({t.teacher_code})
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => void handleAssignTeacher()}
                    className="rounded-xl bg-[#F47721] px-4 py-2 text-xs font-extrabold text-white cursor-pointer"
                  >
                    Assign
                  </button>
                </div>
              </div>

              {/* Enrol Student */}
              <div className="rounded-xl border border-slate-200 p-4 space-y-3">
                <h3 className="text-sm font-extrabold text-[#101C3A]">
                  Enrolled Students ({batchStudents.length} / {selectedBatch.capacity})
                </h3>
                <div className="flex gap-2">
                  <select
                    value={enrolStudentId}
                    onChange={(e) => setEnrolStudentId(e.target.value)}
                    className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-xs"
                  >
                    <option value="">Select Student to Enrol</option>
                    {allStudents.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.full_name} ({s.student_id})
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => void handleEnrolStudent()}
                    className="inline-flex items-center gap-1 rounded-xl bg-[#16A36A] px-4 py-2 text-xs font-extrabold text-white cursor-pointer"
                  >
                    <UserPlus className="h-3.5 w-3.5" />
                    Enrol
                  </button>
                </div>

                {batchStudents.length === 0 ? (
                  <p className="text-xs text-slate-500 py-3">No students enrolled in this batch.</p>
                ) : (
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-slate-200 text-slate-500 uppercase">
                      <tr>
                        <th className="py-2">Student ID</th>
                        <th className="py-2">Name</th>
                        <th className="py-2">Mobile</th>
                        <th className="py-2 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {batchStudents.map((st) => (
                        <tr key={st.enrolment_id}>
                          <td className="py-2 font-mono font-bold text-[#101C3A]">{st.student_id}</td>
                          <td className="py-2 font-semibold">{st.full_name}</td>
                          <td className="py-2 text-slate-600">{st.mobile}</td>
                          <td className="py-2 text-right">
                            <button
                              type="button"
                              onClick={() => setTransferTarget(st)}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 font-bold text-[#101C3A] hover:border-[#F47721] cursor-pointer"
                            >
                              <ArrowRightLeft className="h-3 w-3" />
                              Transfer
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Transfer Modal */}
      {transferTarget && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
            <h3 className="text-base font-extrabold text-[#101C3A]">
              Transfer {transferTarget.full_name}
            </h3>
            <form onSubmit={handleTransfer} className="mt-4 space-y-4">
              <select
                required
                value={targetBatchId}
                onChange={(e) => setTargetBatchId(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="">Select Target Batch</option>
                {batches
                  .filter((b) => b.id !== selectedBatch?.id && b.status === 'active')
                  .map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name} ({b.course_name})
                    </option>
                  ))}
              </select>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setTransferTarget(null)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-[#F47721] px-4 py-2 text-xs font-extrabold text-white cursor-pointer"
                >
                  Confirm Transfer
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
