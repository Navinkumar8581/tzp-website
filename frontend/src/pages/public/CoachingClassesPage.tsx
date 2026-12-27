import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, BookOpen, CheckCircle2, GraduationCap, Trophy } from 'lucide-react';
import { apiRequest } from '../../services/apiClient';
import { FALLBACK_COACHING_CLASSES } from '../../services/constants';
import { useSite } from '../../context/SiteContext';
import { useLanguage } from '../../context/LanguageContext';
import type { CoachingClass } from '../../types';
import { LoadingState } from '../../components/common/StateViews';
import { usePageMeta } from '../../hooks/usePageMeta';

const COACHING_DESC_I18N: Record<string, { en: string; hi: string }> = {
  'pre-foundation-class-1-5': {
    en: 'Strong early foundation in reading, writing, Mathematics and Science with personal attention for young learners.',
    hi: 'छोटे विद्यार्थियों के लिए पढ़ने-लिखने, गणित और विज्ञान में मजबूत शुरुआती नींव व व्यक्तिगत ध्यान।',
  },
  'foundation-class-6-10': {
    en: 'Concept clarity, chapter-wise practice and board exam preparation for CBSE and Bihar Board students.',
    hi: 'CBSE और बिहार बोर्ड विद्यार्थियों के लिए अवधारणा स्पष्टता, नियमित अभ्यास और बोर्ड परीक्षा तैयारी।',
  },
  'olympiad-preparation': {
    en: 'Additional practice in logical reasoning, analytical thinking and problem-solving drills alongside school academics.',
    hi: 'नियमित स्कूल पाठ्यक्रम के साथ लॉजिकल रीज़निंग, गणितीय सोच और समस्या समाधान का विशेष अभ्यास।',
  },
};

export function CoachingClassesPage() {
  const { apiConnected } = useSite();
  const { lang, t } = useLanguage();
  const [classes, setClasses] = useState<CoachingClass[]>(FALLBACK_COACHING_CLASSES);
  const [loading, setLoading] = useState(false);

  usePageMeta(
    'Coaching Classes',
    'Coaching Classes at Tech Zen पाठशाला (TZP): Pre-Foundation (Class 1–5), Foundation (Class 6–10), CBSE & Bihar Board and Olympiad Preparation.'
  );

  useEffect(() => {
    if (!apiConnected) return;
    setLoading(true);
    apiRequest<CoachingClass[]>('/public/coaching-classes')
      .then((res) => {
        if (res.data.length > 0) setClasses(res.data);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [apiConnected]);

  return (
    <div>
      <section className="bg-[#FFF8EB] text-[#171717] border-b border-[#F2E2C4] py-8 sm:py-12">
        <div className="tzp-container">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F4510B] px-3 py-1 text-xs font-bold text-white">
            <GraduationCap className="h-3.5 w-3.5" />
            {t('School Coaching Track', 'स्कूल कोचिंग ट्रैक')}
          </span>
          <h1 className="mt-3 text-3xl sm:text-4xl font-extrabold">
            {t('Coaching Classes', 'कोचिंग कक्षाएँ')}
          </h1>
          <p className="mt-2 max-w-2xl text-sm sm:text-base text-neutral-700">
            {t(
              'Structured Pre-Foundation (Class 1–5), Foundation (Class 6–10) and Olympiad Preparation for CBSE and Bihar Board students.',
              'CBSE और बिहार बोर्ड के विद्यार्थियों के लिए Pre-Foundation (कक्षा 1–5), Foundation (कक्षा 6–10) और ओलंपियाड तैयारी।'
            )}
          </p>
        </div>
      </section>

      <section className="py-10 sm:py-14">
        <div className="tzp-container space-y-6">
          {loading ? (
            <LoadingState message={t('Loading coaching classes...', 'कोचिंग कक्षाएँ लोड हो रही हैं...')} />
          ) : (
            classes.map((cls) => {
              const Icon =
                cls.track === 'olympiad'
                  ? Trophy
                  : cls.track === 'pre_foundation'
                    ? GraduationCap
                    : BookOpen;
              const accentClass =
                cls.track === 'olympiad'
                  ? 'border-[#FFC928] bg-[#FFF8EB]'
                  : 'border-slate-200 bg-white';
              const localized = COACHING_DESC_I18N[cls.slug];
              const bodyText = localized
                ? localized[lang]
                : cls.detailed_description || cls.short_description;

              return (
                <article
                  key={cls.id}
                  className={`rounded-2xl border p-6 sm:p-8 shadow-xs ${accentClass}`}
                >
                  <div className="flex flex-col gap-6 lg:flex-row lg:items-start lg:justify-between">
                    <div className="space-y-4 max-w-3xl">
                      <div className="flex flex-wrap items-center gap-3">
                        <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#F4510B] text-white">
                          <Icon className="h-6 w-6" />
                        </span>
                        <div>
                          <span className="text-xs font-bold uppercase tracking-wider text-[#F4510B]">
                            {cls.class_range}
                          </span>
                          <h2 className="text-2xl font-extrabold text-[#171717]">{cls.title}</h2>
                        </div>
                      </div>

                      <p className="text-sm sm:text-base text-slate-700 leading-relaxed">
                        {bodyText}
                      </p>

                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-bold text-slate-500 mr-1">
                          {t('Boards:', 'बोर्ड:')}
                        </span>
                        {cls.boards.map((board) => (
                          <span
                            key={board}
                            className="rounded-full bg-[#171717] px-3 py-1 text-xs font-semibold text-white"
                          >
                            {board}
                          </span>
                        ))}
                      </div>

                      {cls.subjects.length > 0 && (
                        <div>
                          <p className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">
                            {t('Subjects Covered', 'शामिल विषय')}
                          </p>
                          <div className="flex flex-wrap gap-2">
                            {cls.subjects.map((sub) => {
                              const name = typeof sub === 'string' ? sub : sub.name;
                              return (
                                <span
                                  key={name}
                                  className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs sm:text-sm font-semibold text-[#171717]"
                                >
                                  {name}
                                </span>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      {cls.highlights.length > 0 && (
                        <ul className="flex flex-wrap gap-x-6 gap-y-2 pt-1">
                          {cls.highlights.map((h) => (
                            <li key={h} className="flex items-center gap-2 text-sm text-slate-700">
                              <CheckCircle2 className="h-4 w-4 text-[#F4510B]" />
                              {h}
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>

                    <div className="flex flex-col gap-2.5 shrink-0 lg:w-56">
                      <Link
                        to="/admission?category=coaching_class"
                        className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#F4510B] px-5 py-3 text-sm font-bold text-white hover:bg-[#D94506]"
                      >
                        {t('Apply for Admission', 'आवेदन करें')}
                        <ArrowRight className="h-4 w-4" />
                      </Link>
                      <Link
                        to="/library"
                        className="inline-flex items-center justify-center gap-2 rounded-xl border border-[#171717]/20 bg-white px-5 py-2.5 text-sm font-bold text-[#171717] hover:bg-slate-50"
                      >
                        {t('School Notes Library', 'स्कूल नोट्स लाइब्रेरी')}
                      </Link>
                    </div>
                  </div>
                </article>
              );
            })
          )}
        </div>
      </section>
    </div>
  );
}
