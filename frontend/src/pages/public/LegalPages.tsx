import { useSite } from '../../context/SiteContext';
import { usePageMeta } from '../../hooks/usePageMeta';

export function PrivacyPolicyPage() {
  const { content, contact } = useSite();
  usePageMeta('Privacy Policy');

  return (
    <div className="py-12 sm:py-16">
      <div className="tzp-container max-w-3xl">
        <div className="rounded-3xl border border-slate-200 bg-white p-7 sm:p-10 shadow-xs space-y-5">
          <span className="inline-block rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-800">
            Admin-editable Draft
          </span>
          <h1 className="text-3xl font-extrabold text-[#171717]">Privacy Policy</h1>
          <div className="prose prose-slate max-w-none whitespace-pre-line text-sm sm:text-base leading-relaxed text-slate-700">
            {(content.privacy_policy_text as string) ||
              `Tech Zen पाठशाला (${contact.email}) में आपकी व्यक्तिगत जानकारी केवल प्रवेश पूछताछ के लिए सुरक्षित रखी जाती है।`}
          </div>
        </div>
      </div>
    </div>
  );
}

export function TermsPage() {
  const { content } = useSite();
  usePageMeta('Terms and Conditions');

  return (
    <div className="py-12 sm:py-16">
      <div className="tzp-container max-w-3xl">
        <div className="rounded-3xl border border-slate-200 bg-white p-7 sm:p-10 shadow-xs space-y-5">
          <span className="inline-block rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-800">
            Admin-editable Draft
          </span>
          <h1 className="text-3xl font-extrabold text-[#171717]">Terms and Conditions</h1>
          <div className="prose prose-slate max-w-none whitespace-pre-line text-sm sm:text-base leading-relaxed text-slate-700">
            {(content.terms_text as string) ||
              'Tech Zen पाठशाला वेबसाइट और अध्ययन सामग्री केवल शैक्षणिक उपयोग के लिए हैं।'}
          </div>
        </div>
      </div>
    </div>
  );
}
