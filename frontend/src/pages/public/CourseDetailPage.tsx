import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, CheckCircle2, BookOpen } from 'lucide-react';
import { apiRequest } from '../../services/apiClient';
import { FALLBACK_COMPUTER_COURSES } from '../../services/constants';
import { useSite } from '../../context/SiteContext';
import type { ComputerCourse } from '../../types';
import { EmptyState, LoadingState } from '../../components/common/StateViews';
import { usePageMeta } from '../../hooks/usePageMeta';

export function CourseDetailPage() {
  const { slug } = useParams();
  const { apiConnected } = useSite();
  const [course, setCourse] = useState<ComputerCourse | null>(() =>
    FALLBACK_COMPUTER_COURSES.find((c) => c.slug === slug) ?? null
  );
  const [loading, setLoading] = useState(false);

  usePageMeta(course ? course.title : 'Course Details', course?.short_description);

  useEffect(() => {
    if (!slug || !apiConnected) return;
    setLoading(true);
    apiRequest<ComputerCourse>(`/public/computer-courses/${encodeURIComponent(slug)}`)
      .then((res) => setCourse(res.data))
      .catch(() => setCourse(null))
      .finally(() => setLoading(false));
  }, [slug, apiConnected]);

  if (loading) return <LoadingState message="कोर्स विवरण लोड हो रहा है..." />;

  if (!course) {
    return (
      <div className="tzp-container py-16">
        <EmptyState
          title="कोर्स नहीं मिला"
          description="यह कोर्स उपलब्ध नहीं है या अभी प्रकाशित नहीं किया गया है।"
          action={
            <Link
              to="/computer-courses"
              className="inline-flex items-center gap-2 rounded-xl bg-[#171717] px-5 py-2.5 text-sm font-bold text-white"
            >
              <ArrowLeft className="h-4 w-4" />
              सभी कोर्सेज देखें
            </Link>
          }
        />
      </div>
    );
  }

  return (
    <div className="py-10 sm:py-14">
      <div className="tzp-container">
        <Link
          to="/computer-courses"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-600 hover:text-[#171717] mb-6"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Computer Courses
        </Link>

        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
          <div className="lg:col-span-8 space-y-6">
            <div>
              <span className="inline-block rounded-full bg-[#FFF8EB] px-3 py-1 text-xs font-bold text-[#171717]">
                {course.category}
              </span>
              <h1 className="mt-3 text-3xl sm:text-4xl font-extrabold text-[#171717]">
                {course.title}
              </h1>
              <p className="mt-3 text-base text-slate-600 leading-relaxed">
                {course.short_description}
              </p>
            </div>

            {course.image_url && (
              <img
                src={course.image_url}
                alt={course.title}
                className="w-full rounded-2xl border border-slate-200 object-cover max-h-96"
              />
            )}

            <div className="rounded-2xl border border-slate-200 bg-white p-6">
              <h2 className="text-xl font-extrabold text-[#171717] mb-3">Course Overview</h2>
              <p className="text-sm sm:text-base leading-relaxed text-slate-700 whitespace-pre-line">
                {course.detailed_description}
              </p>
            </div>

            {course.syllabus.length > 0 && (
              <div className="rounded-2xl border border-slate-200 bg-white p-6">
                <h2 className="flex items-center gap-2 text-xl font-extrabold text-[#171717] mb-4">
                  <BookOpen className="h-5 w-5 text-[#F4510B]" />
                  Syllabus / Modules
                </h2>
                <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {course.syllabus.map((mod, idx) => (
                    <li
                      key={mod}
                      className="flex items-start gap-3 rounded-xl bg-slate-50 p-3.5 text-sm font-medium text-slate-800"
                    >
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#171717] text-xs font-bold text-white">
                        {idx + 1}
                      </span>
                      <span>{mod}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          <aside className="lg:col-span-4 space-y-5">
            <div className="sticky top-24 rounded-3xl border border-slate-200 bg-slate-50 p-6 space-y-5">
              <h3 className="text-lg font-extrabold text-[#171717]">Course Information</h3>

              <dl className="space-y-3 text-sm">
                <div className="flex justify-between gap-2 border-b border-slate-200 pb-2">
                  <dt className="text-slate-500">Category</dt>
                  <dd className="font-bold text-[#171717]">{course.category}</dd>
                </div>
                {course.duration && (
                  <div className="flex justify-between gap-2 border-b border-slate-200 pb-2">
                    <dt className="text-slate-500">Duration</dt>
                    <dd className="font-bold text-[#171717]">{course.duration}</dd>
                  </div>
                )}
                {course.eligibility && (
                  <div className="flex justify-between gap-2 border-b border-slate-200 pb-2">
                    <dt className="text-slate-500">Eligibility</dt>
                    <dd className="font-bold text-[#171717]">{course.eligibility}</dd>
                  </div>
                )}
                {course.fee_visible && course.fee_display && (
                  <div className="flex justify-between gap-2 border-b border-slate-200 pb-2">
                    <dt className="text-slate-500">Fee</dt>
                    <dd className="font-bold text-[#F4510B]">{course.fee_display}</dd>
                  </div>
                )}
              </dl>

              {course.highlights.length > 0 && (
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">
                    Highlights
                  </p>
                  <ul className="space-y-2">
                    {course.highlights.map((h) => (
                      <li key={h} className="flex items-center gap-2 text-sm text-slate-700">
                        <CheckCircle2 className="h-4 w-4 shrink-0 text-[#F4510B]" />
                        {h}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              <Link
                to={`/admission?category=computer_course&course=${encodeURIComponent(course.slug)}`}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#F4510B] px-5 py-3 text-sm font-bold text-white hover:bg-[#D94506] transition-colors"
              >
                Apply for Admission
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                to="/library"
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-[#171717]/20 bg-white px-5 py-2.5 text-sm font-bold text-[#171717] hover:bg-slate-100"
              >
                Browse Free Notes in Library
              </Link>
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}
