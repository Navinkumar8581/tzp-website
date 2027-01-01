import { MessageCircle, Printer, X } from 'lucide-react';
import { TzpLogo } from '../common/TzpLogo';
import { useSite } from '../../context/SiteContext';

export interface ReportCardSummary {
  exam_id: number;
  student_id: number;
  exam_title: string;
  exam_code: string;
  start_date: string;
  student_code: string;
  student_name: string;
  father_guardian_name?: string | null;
  course_name: string;
  batch_name?: string | null;
  total_obtained: string | number;
  total_max: string | number;
  percentage: string | number;
  grade: string;
  division: string;
  result_status: string;
  batch_rank?: number | null;
  course_rank?: number | null;
}

export interface ReportCardSubject {
  id: number;
  subject_name: string;
  max_marks: string | number;
  passing_marks: string | number;
  marks_obtained: string | number;
  grace_marks: string | number;
  attendance_status: string;
  remarks?: string | null;
}

export function ReportCardModal({
  summary,
  subjects,
  institute,
  template,
  onClose,
}: {
  summary: ReportCardSummary;
  subjects: ReportCardSubject[];
  institute?: {
    institute_name?: string;
    address?: string;
    phone_number?: string;
    email?: string;
    authorized_signature_name?: string | null;
    authorized_signature_url?: string | null;
  } | null;
  template?: {
    header_title?: string;
    show_rank?: number;
    show_grade?: number;
    show_division?: number;
    footer_note?: string | null;
  } | null;
  onClose: () => void;
}) {
  const { contact } = useSite();
  const sigName =
    institute?.authorized_signature_name ||
    (contact as unknown as { authorized_signature_name?: string })?.authorized_signature_name ||
    'Authorized Signature';
  const sigUrl =
    institute?.authorized_signature_url ||
    (contact as unknown as { authorized_signature_url?: string })?.authorized_signature_url ||
    null;

  const shareOnWhatsApp = () => {
    const text = [
      `*Tech Zen पाठशाला (TZP) — Report Card*`,
      `Student: *${summary.student_name}* (${summary.student_code})`,
      `Course: ${summary.course_name}${summary.batch_name ? ` (${summary.batch_name})` : ''}`,
      `Exam: ${summary.exam_title} (${summary.exam_code})`,
      `Marks: *${summary.total_obtained} / ${summary.total_max}* (${summary.percentage}%)`,
      `Grade: *${summary.grade}* • Result: *${summary.result_status}*${summary.batch_rank ? ` • Rank #${summary.batch_rank}` : ''}`,
    ].join('\n');
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener,noreferrer');
  };

  return (
    <div className="ims-print-modal fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 print:static print:bg-white print:p-0">
      <div className="w-full max-w-2xl max-h-[92vh] flex flex-col rounded-2xl bg-white shadow-2xl overflow-hidden print:max-w-none print:max-h-none print:rounded-none print:shadow-none print:overflow-visible">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3 print:hidden">
          <h3 className="text-sm font-extrabold text-[#101C3A]">Student Report Card</h3>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={shareOnWhatsApp}
              className="inline-flex items-center gap-1 rounded-lg bg-[#16A36A] hover:bg-[#128556] px-3 py-1.5 text-xs font-extrabold text-white cursor-pointer"
            >
              <MessageCircle className="h-3.5 w-3.5" />
              WhatsApp
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1 rounded-lg bg-[#F47721] px-3 py-1.5 text-xs font-extrabold text-white cursor-pointer"
            >
              <Printer className="h-3.5 w-3.5" />
              Print / Save PDF
            </button>
            <button type="button" onClick={onClose}>
              <X className="h-5 w-5 text-slate-400" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-5 text-xs text-[#101C3A] print:overflow-visible print:p-2">
          {/* Header */}
          <div className="flex items-start justify-between border-b-2 border-[#101C3A] pb-4">
            <div>
              <TzpLogo />
              <p className="mt-2 text-[11px] text-slate-600 max-w-xs">
                {institute?.address || 'Sherpur, Near Bank of Baroda, Muzaffarpur, Bihar'}
              </p>
              <p className="text-[11px] text-slate-600">
                Phone: {institute?.phone_number || '8581897198'} •{' '}
                {institute?.email || 'techzenpathshala@gmail.com'}
              </p>
            </div>
            <div className="text-right">
              <p className="text-[11px] font-extrabold uppercase text-[#F47721]">
                {template?.header_title || 'OFFICIAL EXAMINATION REPORT CARD'}
              </p>
              <p className="mt-1 font-bold">{summary.exam_title}</p>
              <p className="font-mono text-[11px] text-slate-500">{summary.exam_code}</p>
            </div>
          </div>

          {/* Student Info */}
          <div className="grid grid-cols-2 gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
            <div>
              <p className="text-slate-500">Student Name</p>
              <p className="text-sm font-extrabold">{summary.student_name}</p>
              <p className="font-mono text-[11px] font-bold text-[#F47721]">{summary.student_code}</p>
            </div>
            <div>
              <p className="text-slate-500">Course &amp; Batch</p>
              <p className="font-bold">{summary.course_name}</p>
              <p className="text-[11px] text-slate-600">{summary.batch_name || 'All Batches'}</p>
            </div>
          </div>

          {/* Subject-wise Marks */}
          <div className="overflow-x-auto rounded-xl border border-slate-200">
            <table className="w-full text-left min-w-[420px]">
              <thead className="border-b border-slate-200 bg-[#101C3A] text-white uppercase text-[10px]">
                <tr>
                  <th className="px-2.5 py-2 sm:px-3 sm:py-2.5">Subject</th>
                  <th className="px-2 py-2 sm:px-3 sm:py-2.5 text-right">Max</th>
                  <th className="px-2 py-2 sm:px-3 sm:py-2.5 text-right">Pass</th>
                  <th className="px-2 py-2 sm:px-3 sm:py-2.5 text-right">Obtained</th>
                  <th className="px-2 py-2 sm:px-3 sm:py-2.5 text-right">Grace</th>
                  <th className="px-2.5 py-2 sm:px-3 sm:py-2.5">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-[11px] sm:text-xs">
                {subjects.map((s) => (
                  <tr key={s.id}>
                    <td className="px-2.5 py-2 sm:px-3 font-bold">{s.subject_name}</td>
                    <td className="px-2 py-2 sm:px-3 text-right">{s.max_marks}</td>
                    <td className="px-2 py-2 sm:px-3 text-right">{s.passing_marks}</td>
                    <td className="px-2 py-2 sm:px-3 text-right font-extrabold">{s.marks_obtained}</td>
                    <td className="px-2 py-2 sm:px-3 text-right">{s.grace_marks}</td>
                    <td className="px-2.5 py-2 sm:px-3 text-slate-600">
                      {s.attendance_status}
                      {s.remarks ? ` • ${s.remarks}` : ''}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Overall Summary */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="rounded-xl border border-slate-200 p-3">
              <p className="text-slate-500">Total Marks</p>
              <p className="text-base font-extrabold">
                {summary.total_obtained} / {summary.total_max}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 p-3">
              <p className="text-slate-500">Percentage</p>
              <p className="text-base font-extrabold text-[#F47721]">{summary.percentage}%</p>
            </div>
            {(template?.show_grade ?? 1) === 1 && (
              <div className="rounded-xl border border-slate-200 p-3">
                <p className="text-slate-500">Grade / Division</p>
                <p className="text-sm font-extrabold">
                  {summary.grade} ({summary.division})
                </p>
              </div>
            )}
            <div className="rounded-xl border border-slate-200 p-3">
              <p className="text-slate-500">Result &amp; Rank</p>
              <p
                className={`text-sm font-extrabold ${
                  summary.result_status === 'Pass' ? 'text-[#16A36A]' : 'text-[#DC3545]'
                }`}
              >
                {summary.result_status}
                {summary.batch_rank ? ` • Rank #${summary.batch_rank}` : ''}
              </p>
            </div>
          </div>

          {/* Signatures */}
          <div className="pt-8 flex items-end justify-between text-[11px] text-slate-500">
            <p>{template?.footer_note || 'Tech Zen पाठशाला (TZP)'}</p>
            <div className="text-right">
              {sigUrl && (
                <img src={sigUrl} alt={sigName} className="h-10 object-contain ml-auto mb-1" />
              )}
              <div className="w-40 border-t border-slate-400 pt-1 font-bold text-[#101C3A]">
                {sigName}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
