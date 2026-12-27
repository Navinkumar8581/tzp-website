import { Link } from 'react-router-dom';
import { ArrowRight, BookOpen, GraduationCap, Laptop, MapPin, User } from 'lucide-react';
import { useSite } from '../../context/SiteContext';
import { useLanguage } from '../../context/LanguageContext';
import { usePageMeta } from '../../hooks/usePageMeta';

export function AboutPage() {
  const { contact, content } = useSite();
  const { t } = useLanguage();

  usePageMeta(
    'About Us',
    'About Tech Zen पाठशाला (TZP), Director Navin Kumar — Sherpur, Near Shiv Mandir, Muzaffarpur, Bihar.'
  );

  return (
    <div>
      <section className="bg-[#FFF8EB] text-[#171717] border-b border-[#F2E2C4] py-8 sm:py-12">
        <div className="tzp-container">
          <span className="inline-block rounded-full bg-[#F4510B] px-3 py-1 text-xs font-bold text-white">
            {t(`About ${contact.short_name}`, `${contact.short_name} के बारे में`)}
          </span>
          <h1 className="mt-3 text-3xl sm:text-4xl font-extrabold">{contact.institute_name}</h1>
          <p className="mt-2 text-sm sm:text-base text-neutral-700 max-w-2xl">
            {contact.institute_type}
          </p>
        </div>
      </section>

      <section className="py-10 sm:py-14">
        <div className="tzp-container grid grid-cols-1 gap-8 lg:grid-cols-12">
          <div className="lg:col-span-8 space-y-6">
            <div className="rounded-2xl border border-slate-200 bg-white p-7 sm:p-9">
              <h2 className="text-2xl font-extrabold text-[#171717] mb-4">
                {t('About Our Institute', 'हमारा परिचय')}
              </h2>
              <p className="text-base leading-relaxed text-slate-700 whitespace-pre-line">
                {t(
                  (content.about_summary as string) ||
                    'Tech Zen पाठशाला (TZP), Sherpur, Near Shiv Mandir, Muzaffarpur, is a Computer Technology & Coaching Institute led by Director Navin Kumar.',
                  'Tech Zen पाठशाला (TZP), शेरपुर, शिव मंदिर के पास, मुज़फ़्फ़रपुर में स्थित एक कंप्यूटर टेक्नोलॉजी एवं कोचिंग संस्थान है, जिसका नेतृत्व निदेशक Navin Kumar करते हैं। यहाँ विद्यार्थियों के लिए आधुनिक कंप्यूटर शिक्षा और स्कूल कोचिंग (कक्षा 1–10, CBSE एवं बिहार बोर्ड) के दो अलग और व्यवस्थित ट्रैक उपलब्ध हैं।'
                )}
              </p>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-6">
                <Laptop className="h-6 w-6 text-[#F4510B] mb-3" />
                <h3 className="font-extrabold text-[#171717]">
                  {t('Computer Education', 'कंप्यूटर शिक्षा')}
                </h3>
                <p className="mt-1.5 text-sm text-slate-600">
                  ADCA, DCA, Tally with GST, Web Designing, Programming &amp; AI.
                </p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-6">
                <GraduationCap className="h-6 w-6 text-[#F4510B] mb-3" />
                <h3 className="font-extrabold text-[#171717]">
                  {t('School Coaching', 'स्कूल कोचिंग')}
                </h3>
                <p className="mt-1.5 text-sm text-slate-600">
                  {t(
                    'Class 1–5 (Foundation), Class 6–10 — CBSE & Bihar Board.',
                    'कक्षा 1–5 (फ़ाउंडेशन), कक्षा 6–10 — CBSE एवं बिहार बोर्ड।'
                  )}
                </p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-6">
                <BookOpen className="h-6 w-6 text-[#F4510B] mb-3" />
                <h3 className="font-extrabold text-[#171717]">
                  {t('Open Library', 'ओपन लाइब्रेरी')}
                </h3>
                <p className="mt-1.5 text-sm text-slate-600">
                  {t(
                    'Free PDF & PPT study materials without requiring student login.',
                    'बिना लॉगिन के मुफ़्त PDF और PPT अध्ययन सामग्री।'
                  )}
                </p>
              </div>
            </div>
          </div>

          <aside className="lg:col-span-4 space-y-5">
            <div className="rounded-2xl border border-slate-200 bg-[#171717] text-white p-7 space-y-5">
              <h3 className="text-lg font-extrabold text-[#FFC928]">
                {t('Official Details', 'आधिकारिक जानकारी')}
              </h3>
              <div className="space-y-4 text-sm">
                <div className="flex items-start gap-3">
                  <User className="h-5 w-5 text-[#F4510B] shrink-0 mt-0.5" />
                  <div>
                    <p className="text-neutral-400 text-xs">{t('Director', 'निदेशक')}</p>
                    <p className="font-bold text-white">{contact.director_name}</p>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <MapPin className="h-5 w-5 text-[#F4510B] shrink-0 mt-0.5" />
                  <div>
                    <p className="text-neutral-400 text-xs">{t('Address', 'पता')}</p>
                    <p className="font-medium text-white">{contact.address}</p>
                  </div>
                </div>
              </div>

              <div className="pt-2 flex flex-col gap-2.5">
                <Link
                  to="/admission"
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#F4510B] px-4 py-3 text-sm font-bold text-white hover:bg-[#D94506]"
                >
                  {t('Apply for Admission', 'एडमिशन के लिए आवेदन करें')}
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <Link
                  to="/contact"
                  className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/25 px-4 py-2.5 text-sm font-bold text-white hover:bg-white/10"
                >
                  {t('Contact Us', 'संपर्क करें')}
                </Link>
              </div>
            </div>
          </aside>
        </div>
      </section>
    </div>
  );
}
