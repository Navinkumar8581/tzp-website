import { useMemo } from 'react';
import { Link, useParams } from 'react-router-dom';
import { CheckCircle2, Home, Printer, MessageCircle } from 'lucide-react';
import { useSite } from '../../context/SiteContext';
import { buildWhatsAppLink } from '../../services/constants';
import { usePageMeta } from '../../hooks/usePageMeta';

interface StoredSummary {
  application_number: string;
  student_full_name?: string;
  admission_category?: string;
  selected_program_name?: string;
  board_selection?: string;
  submitted_at?: string;
  message?: string;
}

export function AdmissionAcknowledgementPage() {
  const { applicationNumber } = useParams();
  const { contact } = useSite();

  usePageMeta('Admission Acknowledgement');

  const summary = useMemo<StoredSummary | null>(() => {
    try {
      const raw = sessionStorage.getItem('tzp_last_admission');
      if (!raw) return null;
      const parsed = JSON.parse(raw) as StoredSummary;
      if (parsed.application_number === applicationNumber) return parsed;
      return null;
    } catch {
      return null;
    }
  }, [applicationNumber]);

  const appNo = applicationNumber || summary?.application_number || 'TZP-APPLICATION';

  return (
    <div className="py-14 sm:py-20 bg-slate-50 min-h-[70vh]">
      <div className="tzp-container max-w-2xl">
        <div className="rounded-3xl border border-emerald-200 bg-white p-8 sm:p-10 shadow-sm text-center">
          <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-emerald-100 text-emerald-600">
            <CheckCircle2 className="h-9 w-9" />
          </div>

          <h1 className="text-2xl sm:text-3xl font-extrabold text-[#171717]">
            आवेदन सफलतापूर्वक प्राप्त हुआ!
          </h1>
          <p className="mt-3 text-sm sm:text-base text-slate-600 leading-relaxed">
            {summary?.message ||
              'आपका Admission Application सफलतापूर्वक जमा हो गया है। हमारी टीम जल्द ही आपसे संपर्क करेगी।'}
          </p>

          <div className="mt-7 rounded-2xl border border-dashed border-[#171717]/30 bg-[#171717]/5 px-6 py-5">
            <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Your Application Number
            </p>
            <p className="mt-1 text-2xl sm:text-3xl font-extrabold tracking-wide text-[#171717]">
              {appNo}
            </p>
            <p className="mt-1.5 text-xs text-slate-500">
              कृपया भविष्य के संदर्भ के लिए इस नंबर को सुरक्षित रखें।
            </p>
          </div>

          {summary && (
            <dl className="mt-6 grid grid-cols-1 gap-3 rounded-2xl bg-slate-50 p-5 text-left text-sm sm:grid-cols-2">
              {summary.student_full_name && (
                <div>
                  <dt className="text-xs font-semibold text-slate-500">Student Name</dt>
                  <dd className="font-bold text-[#171717]">{summary.student_full_name}</dd>
                </div>
              )}
              {summary.selected_program_name && (
                <div>
                  <dt className="text-xs font-semibold text-slate-500">Selected Course / Class</dt>
                  <dd className="font-bold text-[#171717]">{summary.selected_program_name}</dd>
                </div>
              )}
              {summary.admission_category && (
                <div>
                  <dt className="text-xs font-semibold text-slate-500">Category</dt>
                  <dd className="font-bold text-[#171717]">
                    {summary.admission_category === 'computer_course'
                      ? 'Computer Course'
                      : 'Coaching Classes'}
                  </dd>
                </div>
              )}
              {summary.board_selection && (
                <div>
                  <dt className="text-xs font-semibold text-slate-500">Board</dt>
                  <dd className="font-bold text-[#171717]">{summary.board_selection}</dd>
                </div>
              )}
            </dl>
          )}

          <div className="mt-8 flex flex-wrap items-center justify-center gap-3 print:hidden">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-5 py-2.5 text-sm font-bold text-[#171717] hover:bg-slate-100"
            >
              <Printer className="h-4 w-4" />
              Print Receipt
            </button>
            <a
              href={buildWhatsAppLink(
                contact.whatsapp_number,
                `नमस्ते! मैंने Tech Zen पाठशाला में Admission Application जमा किया है। मेरा Application Number है: ${appNo}`
              )}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-2 rounded-xl bg-[#F4510B] px-5 py-2.5 text-sm font-bold text-white hover:bg-[#D94506]"
            >
              <MessageCircle className="h-4 w-4" />
              Share on WhatsApp
            </a>
            <Link
              to="/"
              className="inline-flex items-center gap-2 rounded-xl bg-[#171717] px-5 py-2.5 text-sm font-bold text-white hover:bg-[#262626]"
            >
              <Home className="h-4 w-4" />
              Back to Home
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
