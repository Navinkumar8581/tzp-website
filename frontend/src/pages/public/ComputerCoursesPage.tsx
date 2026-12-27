import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, CheckCircle2, Laptop } from 'lucide-react';
import { apiRequest } from '../../services/apiClient';
import { FALLBACK_COMPUTER_COURSES } from '../../services/constants';
import { useSite } from '../../context/SiteContext';
import { COURSE_DESCRIPTIONS_I18N, useLanguage } from '../../context/LanguageContext';
import type { ComputerCourse } from '../../types';
import { LoadingState, EmptyState } from '../../components/common/StateViews';
import { usePageMeta } from '../../hooks/usePageMeta';

export function ComputerCoursesPage() {
  const { apiConnected } = useSite();
  const { lang, t } = useLanguage();
  const [courses, setCourses] = useState<ComputerCourse[]>(FALLBACK_COMPUTER_COURSES);
  const [loading, setLoading] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState('All');

  usePageMeta(
    'Computer Courses',
    'Computer Courses at Tech Zen पाठशाला (TZP): ADCA, DCA, Tally with GST, MS Office, Advanced Excel, Computer Typing, Web Designing, Programming (C, C++, Java, Python) and AI.'
  );

  useEffect(() => {
    if (!apiConnected) return;
    setLoading(true);
    apiRequest<ComputerCourse[]>('/public/computer-courses')
      .then((res) => {
        if (res.data.length > 0) setCourses(res.data);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [apiConnected]);

  const categories = ['All', ...Array.from(new Set(courses.map((c) => c.category)))];
  const filtered =
    selectedCategory === 'All' ? courses : courses.filter((c) => c.category === selectedCategory);

  return (
    <div>
      <section className="bg-[#FFF8EB] text-[#171717] border-b border-[#F2E2C4] py-8 sm:py-12">
        <div className="tzp-container">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F4510B] px-3 py-1 text-xs font-bold text-white">
            <Laptop className="h-3.5 w-3.5" />
            {t('Computer Technology Track', 'कंप्यूटर टेक्नोलॉजी ट्रैक')}
          </span>
          <h1 className="mt-3 text-3xl sm:text-4xl font-extrabold">
            {t('Computer Courses', 'कंप्यूटर कोर्सेज')}
          </h1>
          <p className="mt-2 max-w-2xl text-sm sm:text-base text-neutral-700">
            {t(
              'Practical training courses ranging from beginner computer literacy to programming and Artificial Intelligence (AI).',
              'शुरुआती कंप्यूटर साक्षरता से लेकर प्रोग्रामिंग और आर्टिफिशियल इंटेलिजेंस (AI) तक के व्यावहारिक कोर्सेज।'
            )}
          </p>
        </div>
      </section>

      <section className="py-10 sm:py-14">
        <div className="tzp-container">
          <div className="mb-8 flex flex-wrap gap-2">
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`rounded-full px-4 py-2 text-sm font-semibold transition-colors cursor-pointer ${
                  selectedCategory === cat
                    ? 'bg-[#F4510B] text-white'
                    : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                }`}
              >
                {cat === 'All' ? t('All', 'सभी') : cat}
              </button>
            ))}
          </div>

          {loading ? (
            <LoadingState message={t('Loading courses...', 'कोर्सेज लोड हो रहे हैं...')} />
          ) : filtered.length === 0 ? (
            <EmptyState
              title={t('No courses in this category', 'इस श्रेणी में कोई कोर्स उपलब्ध नहीं है')}
              description={t(
                'Please select another category or browse all courses.',
                'कृपया कोई अन्य श्रेणी चुनें या सभी कोर्सेज देखें।'
              )}
            />
          ) : (
            <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
              {filtered.map((course) => {
                const i18nDesc = COURSE_DESCRIPTIONS_I18N[course.slug];
                const description = i18nDesc ? i18nDesc[lang] : course.short_description;
                return (
                  <article
                    key={course.id}
                    className="flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs hover:border-[#F4510B] hover:shadow-md transition-all"
                  >
                    {course.image_url && (
                      <img
                        src={course.image_url}
                        alt={course.title}
                        loading="lazy"
                        className="h-44 w-full object-cover"
                      />
                    )}
                    <div className="flex flex-1 flex-col p-6">
                      <div className="flex items-center justify-between gap-2 mb-3">
                        <span className="rounded-lg bg-[#FFF8EB] px-2.5 py-1 text-xs font-bold text-[#F4510B]">
                          {course.category}
                        </span>
                        {course.duration && (
                          <span className="text-xs font-semibold text-slate-500">
                            {course.duration}
                          </span>
                        )}
                      </div>
                      <h2 className="text-lg font-extrabold text-[#171717] leading-snug">
                        {course.title}
                      </h2>
                      <p className="mt-2 text-sm leading-relaxed text-slate-600 flex-1">
                        {description}
                      </p>

                      {course.highlights.length > 0 && (
                        <ul className="mt-4 space-y-1.5">
                          {course.highlights.slice(0, 3).map((h) => (
                            <li key={h} className="flex items-center gap-2 text-xs text-slate-700">
                              <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#F4510B]" />
                              {h}
                            </li>
                          ))}
                        </ul>
                      )}

                      {course.fee_visible && course.fee_display && (
                        <p className="mt-4 rounded-lg bg-[#FFF8EB] px-3 py-1.5 text-xs font-bold text-[#F4510B]">
                          {t('Fee', 'शुल्क')}: {course.fee_display}
                        </p>
                      )}

                      <div className="mt-5 flex items-center gap-2 border-t border-slate-100 pt-4">
                        <Link
                          to={`/computer-courses/${course.slug}`}
                          className="flex-1 rounded-xl border border-[#171717]/20 px-3 py-2 text-center text-xs sm:text-sm font-bold text-[#171717] hover:bg-slate-50"
                        >
                          {t('View Details', 'विवरण देखें')}
                        </Link>
                        <Link
                          to={`/admission?category=computer_course&course=${encodeURIComponent(course.slug)}`}
                          className="flex-1 inline-flex items-center justify-center gap-1 rounded-xl bg-[#F4510B] px-3 py-2 text-xs sm:text-sm font-bold text-white hover:bg-[#D94506]"
                        >
                          {t('Admission', 'एडमिशन')}
                          <ArrowRight className="h-3.5 w-3.5" />
                        </Link>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}

          <p className="mt-10 rounded-2xl border border-slate-200 bg-slate-50 p-5 text-xs sm:text-sm text-slate-600">
            <strong>{t('Note:', 'नोट:')}</strong>{' '}
            {t(
              'Exact course duration, batch timings and fees are displayed only when confirmed and published by the institute. For details, please ',
              'कोर्स की सटीक अवधि, बैच समय और शुल्क केवल संस्था द्वारा पुष्टि किए जाने पर ही प्रकाशित किए जाते हैं। विस्तृत जानकारी के लिए '
            )}
            <Link to="/contact" className="font-bold text-[#F4510B] underline">
              {t('contact us', 'संपर्क करें')}
            </Link>
            {t(' or fill out the ', ' या सीधे ')}
            <Link to="/admission" className="font-bold text-[#171717] underline">
              {t('Online Admission Form', 'ऑनलाइन एडमिशन फ़ॉर्म')}
            </Link>
            {t('.', ' भरें।')}
          </p>
        </div>
      </section>
    </div>
  );
}
