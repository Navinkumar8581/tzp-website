import { Printer, X } from 'lucide-react';
import { TzpLogo } from '../common/TzpLogo';
import { useSite } from '../../context/SiteContext';

export interface IdCardStudentData {
  id: number;
  student_id: string;
  full_name: string;
  father_guardian_name: string;
  mobile?: string | null;
  guardian_mobile: string;
  address?: string | null;
  admission_date: string;
  photo_url?: string | null;
  status: 'active' | 'inactive';
  active_courses?: string | null;
  active_batches?: string | null;
  school_or_board?: string | null;
}

interface StudentIdCardModalProps {
  students: IdCardStudentData[];
  institute?: {
    institute_name?: string;
    address?: string;
    phone_number?: string;
    email?: string;
    authorized_signature_name?: string | null;
    authorized_signature_url?: string | null;
  } | null;
  onClose: () => void;
}

function detectStudentTrack(student: IdCardStudentData): 'computer' | 'academic' {
  const coursesText = `${student.active_courses || ''} ${student.school_or_board || ''}`.toLowerCase();
  if (
    coursesText.includes('class ') ||
    coursesText.includes('cbse') ||
    coursesText.includes('bihar board') ||
    coursesText.includes('coaching')
  ) {
    return 'academic';
  }
  return 'computer';
}

function SingleIdCard({
  student,
  institute,
}: {
  student: IdCardStudentData;
  institute?: StudentIdCardModalProps['institute'];
}) {
  const { contact } = useSite();
  const sigName =
    institute?.authorized_signature_name ||
    (contact as unknown as { authorized_signature_name?: string })?.authorized_signature_name ||
    'Authorized Signatory';
  const sigUrl =
    institute?.authorized_signature_url ||
    (contact as unknown as { authorized_signature_url?: string })?.authorized_signature_url ||
    null;
  const track = detectStudentTrack(student);
  const isAcademic = track === 'academic';

  return (
    <div className="break-inside-avoid rounded-2xl border-2 border-[#101C3A] bg-white overflow-hidden shadow-md w-full max-w-[360px] mx-auto">
      {/* Top Institute Header */}
      <div className="bg-[#101C3A] px-4 py-3 text-white border-b-4 border-[#F47721]">
        <div className="flex items-center justify-between gap-2">
          <div className="bg-white rounded-lg px-2 py-1">
            <TzpLogo />
          </div>
          <span
            className={`rounded-full px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wide ${
              isAcademic
                ? 'bg-[#FFC928] text-[#101C3A]'
                : 'bg-[#F47721] text-white'
            }`}
          >
            {isAcademic ? 'Coaching Class' : 'Computer Course'}
          </span>
        </div>
        <p className="mt-2 text-[10px] text-slate-200 leading-snug">
          {institute?.address || 'Sherpur, Near Bank of Baroda, Muzaffarpur, Bihar, India'}
        </p>
        <p className="text-[10px] text-[#FFC928] font-semibold">
          Mob: {institute?.phone_number || '8581897198'} • {institute?.email || 'techzenpathshala@gmail.com'}
        </p>
      </div>

      {/* Identity Card Title Strip */}
      <div className="bg-[#FFF8EB] border-b border-[#FFC928]/60 px-4 py-1 flex items-center justify-between">
        <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#101C3A]">
          Student Identity Card
        </span>
        <span className="font-mono text-[11px] font-extrabold text-[#F47721]">
          {student.student_id}
        </span>
      </div>

      {/* Body: Photo + Student Details */}
      <div className="p-4 flex gap-3.5 items-start text-[11px] text-[#101C3A]">
        <div className="shrink-0 flex flex-col items-center gap-1.5">
          {student.photo_url ? (
            <img
              src={student.photo_url}
              alt={student.full_name}
              className="h-22 w-20 rounded-xl object-cover border-2 border-[#101C3A]"
            />
          ) : (
            <div className="h-22 w-20 rounded-xl bg-[#101C3A] text-[#FFC928] flex items-center justify-center text-lg font-extrabold border-2 border-[#F47721]">
              {student.full_name.slice(0, 2).toUpperCase()}
            </div>
          )}
          <span
            className={`rounded-full px-2 py-0.5 text-[9px] font-extrabold uppercase ${
              student.status === 'active'
                ? 'bg-[#16A36A]/15 text-[#16A36A]'
                : 'bg-slate-200 text-slate-600'
            }`}
          >
            {student.status}
          </span>
        </div>

        <div className="flex-1 min-w-0 space-y-1">
          <p className="text-sm font-extrabold text-[#101C3A] leading-tight truncate">
            {student.full_name}
          </p>
          <p className="text-slate-600">
            <span className="font-bold text-[#101C3A]">Father/Guardian:</span>{' '}
            {student.father_guardian_name}
          </p>
          <p className="text-slate-600">
            <span className="font-bold text-[#101C3A]">
              {isAcademic ? 'Class / Course:' : 'Computer Course:'}
            </span>{' '}
            {student.active_courses || 'Not Enrolled'}
          </p>
          <p className="text-slate-600">
            <span className="font-bold text-[#101C3A]">Batch:</span>{' '}
            {student.active_batches || '—'}
          </p>
          <p className="text-slate-600">
            <span className="font-bold text-[#101C3A]">Contact:</span>{' '}
            {student.mobile || student.guardian_mobile}
          </p>
          {student.address && (
            <p className="text-slate-600 leading-snug">
              <span className="font-bold text-[#101C3A]">Address:</span>{' '}
              {student.address}
            </p>
          )}
        </div>
      </div>

      {/* Footer Signature */}
      <div className="border-t border-slate-200 bg-slate-50 px-4 py-2 flex items-end justify-between text-[10px] text-slate-500">
        <span>Adm. Date: {String(student.admission_date).slice(0, 10)}</span>
        <div className="text-right">
          {sigUrl && <img src={sigUrl} alt={sigName} className="h-6 object-contain ml-auto mb-0.5" />}
          <span className="font-bold text-[#101C3A]">{sigName}</span>
        </div>
      </div>
    </div>
  );
}

export function StudentIdCardModal({
  students,
  institute,
  onClose,
}: StudentIdCardModalProps) {
  return (
    <div className="ims-print-modal fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 print:static print:bg-white print:p-0">
      <div className="w-full max-w-4xl max-h-[92vh] flex flex-col rounded-2xl bg-white shadow-2xl overflow-hidden print:max-h-none print:shadow-none print:rounded-none">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3 print:hidden">
          <div>
            <h3 className="text-sm font-extrabold text-[#101C3A]">
              Student ID Card Generator ({students.length} {students.length === 1 ? 'Card' : 'Cards'})
            </h3>
            <p className="text-[11px] text-slate-500">
              Separate badge for Computer Course &amp; Coaching Class • Includes Institute Logo &amp; Address
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#F47721] hover:bg-[#D94506] px-3.5 py-1.5 text-xs font-extrabold text-white cursor-pointer"
            >
              <Printer className="h-3.5 w-3.5" />
              Print / Save PDF
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-6 bg-slate-100 print:bg-white print:p-2 print:overflow-visible">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 print:grid-cols-2 print:gap-4">
            {students.map((student) => (
              <SingleIdCard key={student.id} student={student} institute={institute} />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
