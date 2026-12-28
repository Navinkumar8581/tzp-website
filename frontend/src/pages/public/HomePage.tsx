import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BookOpen,
  Brain,
  ChevronRight,
  ExternalLink,
  GraduationCap,
  Layers,
  Mail,
  MapPin,
  MessageCircle,
  Monitor,
  Phone,
  Play,
  Trophy,
  User,
  Users,
} from 'lucide-react';
import { useSite } from '../../context/SiteContext';
import { useLanguage } from '../../context/LanguageContext';
import { apiRequest } from '../../services/apiClient';
import {
  FALLBACK_COMPUTER_COURSES,
  SECONDARY_PHONE,
  YOUTUBE_URL,
  buildWhatsAppLink,
} from '../../services/constants';
import { getYouTubeThumbnailUrl, isSafeYouTubeUrl } from '../../utils/youtube';
import type { AchievementItem, ComputerCourse, YouTubeVideoItem } from '../../types';
import { SocialButtons } from '../../components/common/SocialButtons';
import { HeroHighlightSlider } from '../../components/common/HeroHighlightSlider';
import { usePageMeta } from '../../hooks/usePageMeta';

export function HomePage() {
  const { contact, content, apiConnected } = useSite();
  const { t } = useLanguage();
  const [courses, setCourses] = useState<ComputerCourse[]>(FALLBACK_COMPUTER_COURSES);

  usePageMeta(
    'Home',
    'Tech Zen पाठशाला (TZP), Sherpur, Near Shiv Mandir, Muzaffarpur — Computer Courses (ADCA, DCA, Tally with GST, MS Office, Web Designing, Programming, AI) and Class 1–10 Coaching Classes.'
  );

  useEffect(() => {
    if (!apiConnected) return;
    let active = true;
    apiRequest<ComputerCourse[]>('/public/computer-courses')
      .then((res) => {
        if (active && res.data.length > 0) setCourses(res.data);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [apiConnected]);

  const logoUrl =
    typeof content.logo_url === 'string' && content.logo_url
      ? content.logo_url
      : '/images/tzp-logo.jpg';
  const rawHeroImage = typeof content.hero_image_url === 'string' ? content.hero_image_url : '';
  const hasRealCampusPhoto =
    Boolean(rawHeroImage) &&
    !rawHeroImage.includes('tzp-logo') &&
    !rawHeroImage.includes('hero-tzp.svg');

  const achievements = Array.isArray(content.achievements_list)
    ? (content.achievements_list as AchievementItem[])
    : [];
  const youtubeVideos = Array.isArray(content.youtube_videos)
    ? (content.youtube_videos as YouTubeVideoItem[]).filter((v) => v?.url && isSafeYouTubeUrl(v.url))
    : [];
  const youtubeChannelUrl = contact.social_links?.youtube || YOUTUBE_URL;

  const coachingCards = [
    {
      title: t('Class 1–5', 'कक्षा 1–5'),
      subtitle: t('Foundation Classes', 'फ़ाउंडेशन कक्षाएँ'),
      to: '/coaching-classes',
      bg: 'bg-[#FFF9E0] border-[#F5E1A4]',
      iconBg: 'bg-[#FFC928]/25 text-[#D97706]',
      Icon: Users,
    },
    {
      title: t('Class 6–8', 'कक्षा 6–8'),
      subtitle: t('Academic Support', 'शैक्षणिक सहायता'),
      to: '/coaching-classes',
      bg: 'bg-[#EEF6FF] border-[#CFE3FC]',
      iconBg: 'bg-[#2563EB]/15 text-[#2563EB]',
      Icon: BookOpen,
    },
    {
      title: t('Class 9–10', 'कक्षा 9–10'),
      subtitle: t('Board Exam Preparation', 'बोर्ड परीक्षा तैयारी'),
      to: '/coaching-classes',
      bg: 'bg-[#FFF2EA] border-[#FBD4BD]',
      iconBg: 'bg-[#F4510B]/15 text-[#F4510B]',
      Icon: GraduationCap,
    },
    {
      title: t('Computer Courses', 'कंप्यूटर कोर्सेज'),
      subtitle: t('ADCA, DCA, Tally, MS Office', 'ADCA, DCA, टैली, MS Office'),
      to: '/computer-courses',
      bg: 'bg-[#ECFBF2] border-[#C6ECD5]',
      iconBg: 'bg-[#16A34A]/15 text-[#16A34A]',
      Icon: Monitor,
    },
  ];

  const whyChoose = [
    {
      title: t('Two Separate Tracks', 'दो अलग और स्पष्ट ट्रैक'),
      description: t(
        'Dedicated teaching paths for Computer Courses and School Coaching Classes (Class 1–10).',
        'कंप्यूटर कोर्सेज और स्कूल कोचिंग कक्षाओं (कक्षा 1–10) के लिए अलग-अलग व्यवस्थित पढ़ाई।'
      ),
    },
    {
      title: t('Practical Learning', 'प्रैक्टिकल और सरल शिक्षण'),
      description: t(
        'Hands-on computer lab practice and concept-first academic guidance.',
        'कंप्यूटर लैब में नियमित अभ्यास और अवधारणाओं की स्पष्ट समझ पर ध्यान।'
      ),
    },
    {
      title: t('CBSE & Bihar Board', 'CBSE एवं बिहार बोर्ड'),
      description: t(
        'Structured support for Foundation (1–5), Middle (6–8) and Board Prep (9–10).',
        'फ़ाउंडेशन (1–5), मिडिल (6–8) और बोर्ड परीक्षा (9–10) के लिए मार्गदर्शन।'
      ),
    },
    {
      title: t('Open Digital Library', 'ओपन डिजिटल लाइब्रेरी'),
      description: t(
        'Free PDF and PPT notes accessible anytime without requiring student login.',
        'बिना किसी लॉगिन के मुफ़्त PDF और PPT नोट्स कभी भी देखें और डाउनलोड करें।'
      ),
    },
  ];

  return (
    <div className="bg-white text-[#171717]">
      {/* 1. HERO SECTION */}
      <section className="relative overflow-hidden bg-[#FFF8EB] border-b border-[#F2E2C4]">
        <div
          aria-hidden="true"
          className="pointer-events-none hidden lg:block absolute inset-y-0 right-0 w-[34%] bg-[#FF7A00]"
          style={{ clipPath: 'polygon(26% 0, 100% 0, 100% 100%, 4% 100%)' }}
        />
        <div
          aria-hidden="true"
          className="pointer-events-none hidden lg:block absolute inset-y-0 right-0 w-[35.5%] bg-[#FFC928] opacity-90"
          style={{ clipPath: 'polygon(24% 0, 29% 0, 7% 100%, 2% 100%)' }}
        />

        <div className="tzp-container relative z-10 py-6 sm:py-10 lg:py-12">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-center lg:gap-6">
            <div className="lg:col-span-6 space-y-4">
              <span className="inline-block rounded-full bg-[#F4510B] px-3.5 py-1 text-[11px] sm:text-xs font-bold text-white">
                {t(
                  'Computer Technology & Coaching Institute',
                  'कंप्यूटर टेक्नोलॉजी एवं कोचिंग संस्थान'
                )}
              </span>

              <div className="flex items-center justify-between gap-3 lg:block">
                <h1 className="text-[26px] sm:text-4xl lg:text-[44px] font-extrabold tracking-tight text-[#171717] leading-[1.15]">
                  {t('Welcome to', 'स्वागत है')}
                  <span className="block mt-1">
                    Tech Zen <span className="text-[#F4510B]">पाठशाला (TZP)</span>
                  </span>
                </h1>
                <img
                  src={logoUrl}
                  alt="Tech Zen पाठशाला (TZP) Official Logo"
                  className="lg:hidden h-24 w-24 sm:h-28 sm:w-28 shrink-0 rounded-2xl bg-white object-contain p-1 border border-neutral-200 shadow-sm"
                />
              </div>

              <p className="text-[13px] sm:text-sm font-bold text-[#171717]">
                {t(
                  'Smart Learning  |  Computer Skills  |  Academic Excellence',
                  'स्मार्ट लर्निंग  |  कंप्यूटर कौशल  |  शैक्षणिक उत्कृष्टता'
                )}
              </p>

              <p className="text-sm sm:text-[15px] text-neutral-700 leading-relaxed max-w-xl">
                {t(
                  'Build your knowledge, develop practical computer skills and prepare for a better future.',
                  'सीखें नई तकनीक, बढ़ाएँ अपना ज्ञान और बनाएँ अपने भविष्य को बेहतर।'
                )}
              </p>

              <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
                <Link
                  to="/admission"
                  className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#F4510B] px-6 py-3 text-sm font-bold text-white hover:bg-[#D94506] transition-colors"
                >
                  <GraduationCap className="h-4 w-4" />
                  {t('Online Admission', 'ऑनलाइन एडमिशन')}
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <Link
                  to="/library"
                  className="inline-flex items-center justify-center gap-2 rounded-lg border border-neutral-300 bg-white px-6 py-3 text-sm font-bold text-[#171717] hover:border-[#F4510B] transition-colors"
                >
                  <BookOpen className="h-4 w-4 text-[#F4510B]" />
                  {t('Free Library', 'मुफ़्त लाइब्रेरी')}
                </Link>
              </div>

              <div className="hidden lg:grid grid-cols-2 gap-3 pt-2 max-w-xl">
                <Link
                  to="/computer-courses"
                  className="group flex items-center gap-3 rounded-xl border border-neutral-200 bg-white px-4 py-3 shadow-xs hover:border-[#F4510B] transition-colors"
                >
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#F4510B] text-white">
                    <Monitor className="h-5 w-5" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-extrabold text-[#171717] leading-tight">
                      {t('Computer Courses', 'कंप्यूटर कोर्सेज')}
                    </p>
                    <p className="text-[11px] font-medium text-neutral-600 truncate">
                      {t('ADCA, DCA, Tally, AI & More', 'ADCA, DCA, टैली, AI एवं अन्य')}
                    </p>
                  </div>
                  <ChevronRight className="h-4 w-4 text-neutral-400 group-hover:text-[#F4510B]" />
                </Link>

                <Link
                  to="/coaching-classes"
                  className="group flex items-center gap-3 rounded-xl border border-neutral-200 bg-white px-4 py-3 shadow-xs hover:border-[#F4510B] transition-colors"
                >
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#FF7A00] text-white">
                    <GraduationCap className="h-5 w-5" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-extrabold text-[#171717] leading-tight">
                      {t('Coaching Classes', 'कोचिंग कक्षाएँ')}
                    </p>
                    <p className="text-[11px] font-medium text-neutral-600 truncate">
                      {t('Class 1–10 | CBSE/BSEB', 'कक्षा 1–10 | CBSE/बिहार बोर्ड')}
                    </p>
                  </div>
                  <ChevronRight className="h-4 w-4 text-neutral-400 group-hover:text-[#F4510B]" />
                </Link>
              </div>
            </div>

            <div className="hidden lg:flex lg:col-span-6 items-center justify-end gap-4">
              {hasRealCampusPhoto ? (
                <>
                  <div className="rounded-2xl bg-white p-3 border border-neutral-200 shadow-md shrink-0">
                    <img
                      src={logoUrl}
                      alt="Tech Zen पाठशाला Official Shield Logo"
                      className="h-44 w-44 object-contain"
                    />
                  </div>
                  <div className="w-64 xl:w-72 overflow-hidden rounded-2xl border-4 border-white shadow-md bg-white">
                    <img
                      src={rawHeroImage}
                      alt="Tech Zen पाठशाला Campus"
                      className="h-56 w-full object-cover"
                    />
                  </div>
                </>
              ) : (
                <HeroHighlightSlider logoUrl={logoUrl} />
              )}
            </div>
          </div>

          {/* Mobile Compact Highlight Slider (for testing) */}
          <div className="mt-4 lg:hidden">
            <HeroHighlightSlider logoUrl={logoUrl} />
          </div>

          {/* 2. STATS STRIP */}
          <div className="mt-6 lg:mt-8 rounded-2xl border border-neutral-200 bg-white shadow-sm px-3 py-4 sm:px-6 sm:py-5">
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-4 sm:gap-0 sm:divide-x divide-neutral-200">
              <div className="flex flex-col sm:flex-row items-center justify-center gap-2 sm:gap-3 text-center sm:text-left px-2">
                <Monitor className="h-6 w-6 text-[#F4510B] shrink-0" />
                <div>
                  <p className="text-lg sm:text-xl font-extrabold text-[#F4510B] leading-tight">9</p>
                  <p className="text-[11px] sm:text-xs font-semibold text-neutral-700">
                    {t('Computer Courses', 'कंप्यूटर कोर्सेज')}
                  </p>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row items-center justify-center gap-2 sm:gap-3 text-center sm:text-left px-2">
                <Users className="h-6 w-6 text-[#FF7A00] shrink-0" />
                <div>
                  <p className="text-lg sm:text-xl font-extrabold text-[#F4510B] leading-tight">1–10</p>
                  <p className="text-[11px] sm:text-xs font-semibold text-neutral-700">
                    {t('School Classes', 'स्कूल कक्षाएँ')}
                  </p>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row items-center justify-center gap-2 sm:gap-3 text-center sm:text-left px-2">
                <BookOpen className="h-6 w-6 text-[#F4510B] shrink-0" />
                <div>
                  <p className="text-lg sm:text-xl font-extrabold text-[#F4510B] leading-tight">
                    {t('Free', 'मुफ़्त')}
                  </p>
                  <p className="text-[11px] sm:text-xs font-semibold text-neutral-700">
                    {t('PDF Library', 'PDF लाइब्रेरी')}
                  </p>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row items-center justify-center gap-2 sm:gap-3 text-center sm:text-left px-2">
                <User className="h-6 w-6 text-[#FF7A00] shrink-0" />
                <div>
                  <p className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wide text-neutral-500 leading-none">
                    {t('Director', 'निदेशक')}
                  </p>
                  <p className="text-sm sm:text-base font-extrabold text-[#F4510B] leading-tight mt-0.5">
                    {contact.director_name}
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Mobile Course Cards */}
          <div className="grid grid-cols-2 gap-2.5 mt-4 lg:hidden">
            <Link
              to="/computer-courses"
              className="flex items-start gap-2.5 rounded-xl border border-neutral-200 bg-white p-3 shadow-xs"
            >
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#F4510B] text-white">
                <Monitor className="h-4 w-4" />
              </span>
              <div className="min-w-0">
                <p className="text-xs font-extrabold text-[#171717] leading-tight">
                  {t('Computer Courses', 'कंप्यूटर कोर्सेज')}
                </p>
                <p className="text-[10px] text-neutral-600 mt-0.5 leading-snug">
                  ADCA, DCA, Tally &amp; AI
                </p>
              </div>
            </Link>

            <Link
              to="/coaching-classes"
              className="flex items-start gap-2.5 rounded-xl border border-neutral-200 bg-white p-3 shadow-xs"
            >
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#FF7A00] text-white">
                <GraduationCap className="h-4 w-4" />
              </span>
              <div className="min-w-0">
                <p className="text-xs font-extrabold text-[#171717] leading-tight">
                  {t('Coaching Classes', 'कोचिंग कक्षाएँ')}
                </p>
                <p className="text-[10px] text-neutral-600 mt-0.5 leading-snug">
                  {t('Class 1–10 • CBSE/BSEB', 'कक्षा 1–10 • CBSE/BSEB')}
                </p>
              </div>
            </Link>
          </div>
        </div>
      </section>

      {/* 3. KEY FEATURES */}
      <section className="py-8 sm:py-10 bg-white border-b border-neutral-100">
        <div className="tzp-container">
          <div className="mb-5 lg:hidden">
            <h2 className="text-xl font-extrabold text-[#171717]">
              {t('Our Key Features', 'हमारी मुख्य सुविधाएँ')}
            </h2>
            <div className="mt-1.5 h-1 w-14 rounded-full bg-[#F4510B]" />
          </div>

          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-5">
            <div className="flex flex-col sm:flex-row items-center sm:items-start text-center sm:text-left gap-2.5 sm:gap-3.5 rounded-xl border border-neutral-200 bg-[#F5F5F5]/60 lg:bg-white p-4">
              <Monitor className="h-6 w-6 text-[#F4510B] shrink-0 mt-0.5" />
              <div>
                <h3 className="text-sm font-extrabold text-[#171717]">
                  {t('Computer Lab', 'कंप्यूटर लैब')}
                </h3>
                <p className="text-xs text-neutral-600 mt-0.5">
                  {t('Practical Training', 'प्रैक्टिकल प्रशिक्षण')}
                </p>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row items-center sm:items-start text-center sm:text-left gap-2.5 sm:gap-3.5 rounded-xl border border-neutral-200 bg-[#F5F5F5]/60 lg:bg-white p-4">
              <Layers className="h-6 w-6 text-[#F4510B] shrink-0 mt-0.5" />
              <div>
                <h3 className="text-sm font-extrabold text-[#171717]">
                  {t('CBSE & Bihar Board', 'CBSE एवं बिहार बोर्ड')}
                </h3>
                <p className="text-xs text-neutral-600 mt-0.5">
                  {t('Class 1–10 Coaching', 'कक्षा 1–10 कोचिंग')}
                </p>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row items-center sm:items-start text-center sm:text-left gap-2.5 sm:gap-3.5 rounded-xl border border-neutral-200 bg-[#F5F5F5]/60 lg:bg-white p-4">
              <BookOpen className="h-6 w-6 text-[#F4510B] shrink-0 mt-0.5" />
              <div>
                <h3 className="text-sm font-extrabold text-[#171717]">
                  {t('Open Library', 'ओपन लाइब्रेरी')}
                </h3>
                <p className="text-xs text-neutral-600 mt-0.5">
                  {t('No Student Login', 'बिना लॉगिन एक्सेस')}
                </p>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row items-center sm:items-start text-center sm:text-left gap-2.5 sm:gap-3.5 rounded-xl border border-neutral-200 bg-[#F5F5F5]/60 lg:bg-white p-4">
              <Brain className="h-6 w-6 text-[#F4510B] shrink-0 mt-0.5" />
              <div>
                <h3 className="text-sm font-extrabold text-[#171717]">
                  {t('Olympiad Prep', 'ओलंपियाड तैयारी')}
                </h3>
                <p className="text-xs text-neutral-600 mt-0.5">
                  {t('Logic & Reasoning', 'लॉजिक एवं रीज़निंग')}
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 4. COACHING CLASSES */}
      <section className="py-9 sm:py-12 bg-white">
        <div className="tzp-container">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between mb-6">
            <div>
              <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#F4510B]">
                {t('Academic & Computer Learning', 'शैक्षणिक एवं कंप्यूटर शिक्षा')}
              </p>
              <h2 className="mt-1 text-2xl sm:text-3xl font-extrabold text-[#171717]">
                {t('Coaching Classes (Class 1–10)', 'कोचिंग कक्षाएँ (कक्षा 1–10)')}
              </h2>
            </div>
            <Link
              to="/coaching-classes"
              className="self-start sm:self-auto inline-flex items-center gap-1.5 rounded-lg border border-neutral-300 bg-white px-4 py-2 text-xs sm:text-sm font-bold text-[#171717] hover:border-[#F4510B] hover:text-[#F4510B] transition-colors"
            >
              {t('View All Classes', 'सभी कक्षाएँ देखें')}
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>

          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
            {coachingCards.map(({ title, subtitle, to, bg, iconBg, Icon }) => (
              <Link
                key={title}
                to={to}
                className={`group flex items-center gap-3.5 rounded-xl border p-4 sm:p-5 transition-colors hover:border-[#F4510B] ${bg}`}
              >
                <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${iconBg}`}>
                  <Icon className="h-5 w-5" />
                </span>
                <div className="min-w-0 flex-1">
                  <h3 className="text-base font-extrabold text-[#171717] leading-snug">{title}</h3>
                  <p className="text-xs font-medium text-neutral-700 mt-0.5">{subtitle}</p>
                </div>
                <ChevronRight className="h-4 w-4 shrink-0 text-neutral-400 group-hover:text-[#F4510B] lg:hidden" />
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* 5. COMPUTER COURSES (Ultra-Compact Grid) */}
      <section className="py-6 sm:py-7 bg-[#F5F5F5] border-y border-neutral-200">
        <div className="tzp-container">
          <div className="flex items-center justify-between gap-2 mb-3.5">
            <div>
              <p className="text-[10px] font-extrabold uppercase tracking-wider text-[#F4510B]">
                {t('Practical Skill Programs', 'व्यावहारिक कौशल कार्यक्रम')}
              </p>
              <h2 className="text-lg sm:text-2xl font-extrabold text-[#171717] leading-tight">
                {t('Our Computer Courses', 'हमारे कंप्यूटर कोर्सेज')}
              </h2>
            </div>
            <Link
              to="/computer-courses"
              className="inline-flex items-center gap-1 rounded-lg bg-white border border-neutral-200 px-3 py-1.5 text-[11px] sm:text-xs font-bold text-[#F4510B] hover:border-[#F4510B] transition-colors shrink-0"
            >
              {t('View All', 'सभी देखें')}
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          <div className="grid grid-cols-2 gap-2 sm:gap-2.5 lg:grid-cols-3">
            {courses.map((course) => (
              <Link
                key={course.id}
                to={`/computer-courses/${course.slug}`}
                className="group flex items-center justify-between gap-2 rounded-lg border border-neutral-200 bg-white px-3 py-2.5 hover:border-[#F4510B] hover:bg-[#FFF8EB]/50 transition-all min-w-0"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span className="inline-block h-1.5 w-1.5 rounded-full bg-[#F4510B] shrink-0" />
                    <h3 className="text-[12.5px] sm:text-[13.5px] font-extrabold text-[#171717] leading-tight truncate group-hover:text-[#F4510B] transition-colors">
                      {course.title}
                    </h3>
                  </div>
                  <p className="mt-0.5 pl-3 text-[10px] sm:text-[11px] font-semibold text-neutral-500 truncate">
                    {course.category}
                    {course.duration ? ` • ${course.duration}` : ''}
                    {course.fee_visible && course.fee_display ? ` • ${course.fee_display}` : ''}
                  </p>
                </div>
                <ChevronRight className="h-4 w-4 text-neutral-400 group-hover:text-[#F4510B] group-hover:translate-x-0.5 transition-all shrink-0" />
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* 6. WHY CHOOSE US */}
      <section className="py-7 sm:py-9 bg-white">
        <div className="tzp-container">
          <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-2 mb-5">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FFF8EB] border border-[#FFC928]/60 px-3 py-0.5 text-[11px] font-extrabold uppercase tracking-wider text-[#F4510B]">
                {t('Why Choose Us?', 'हमें क्यों चुनें?')}
              </span>
              <h2 className="mt-2 text-xl sm:text-2xl lg:text-[28px] font-extrabold text-[#171717] tracking-tight">
                {t('Trusted Academic & Tech Guidance', 'विश्वसनीय शैक्षणिक एवं तकनीकी मार्गदर्शन')}
              </h2>
            </div>
            <p className="text-xs sm:text-sm text-neutral-600 max-w-md">
              {t(
                'Structured classroom teaching, hands-on lab practice, and open study notes under Director Navin Kumar.',
                'Director Navin Kumar के मार्गदर्शन में व्यवस्थित कक्षा शिक्षण, प्रैक्टिकल लैब अभ्यास और ओपन स्टडी नोट्स।'
              )}
            </p>
          </div>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {whyChoose.map((item, idx) => {
              const Icon = [Layers, Monitor, GraduationCap, BookOpen][idx % 4];
              return (
                <div
                  key={item.title}
                  className="group flex flex-col rounded-xl border border-neutral-200 border-t-2 border-t-[#F4510B] bg-[#FFF8EB]/70 p-3.5 sm:p-4 hover:bg-white hover:border-[#F4510B] hover:shadow-sm hover:-translate-y-0.5 transition-all"
                >
                  <div className="flex items-center justify-between gap-2 mb-2.5">
                    <span className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-[#F4510B] text-white shadow-xs group-hover:bg-[#FF7A00] transition-colors">
                      <Icon className="h-4.5 w-4.5" />
                    </span>
                    <span className="rounded-md bg-[#FFC928] px-2 py-0.5 text-[10px] font-extrabold text-[#171717]">
                      0{idx + 1}
                    </span>
                  </div>
                  <h3 className="text-[13px] sm:text-sm font-extrabold text-[#171717] leading-snug">
                    {item.title}
                  </h3>
                  <p className="mt-1 text-[11px] sm:text-xs text-neutral-700 leading-relaxed">
                    {item.description}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* 7. VERIFIED ACHIEVEMENTS */}
      {achievements.length > 0 && (
        <section className="py-9 sm:py-12 bg-[#FFF8EB] border-t border-[#F2E2C4]">
          <div className="tzp-container">
            <h2 className="text-2xl font-extrabold text-[#171717] mb-5">
              {t('Verified Achievements', 'सत्यापित उपलब्धियाँ')}
            </h2>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              {achievements.map((ach, i) => (
                <div key={i} className="rounded-xl border border-neutral-200 bg-white p-5">
                  <Trophy className="h-5 w-5 text-[#F4510B] mb-2" />
                  <h3 className="font-bold text-sm text-[#171717]">{ach.title}</h3>
                  {ach.subtitle && <p className="text-xs text-neutral-600 mt-1">{ach.subtitle}</p>}
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* 7.5. YOUTUBE VIDEOS SECTION */}
      <section className="py-9 sm:py-12 bg-[#F5F5F5] border-t border-neutral-200">
        <div className="tzp-container">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between mb-6">
            <div>
              <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#FF0000]">
                {t('Video Learning Channel', 'वीडियो लर्निंग चैनल')}
              </p>
              <h2 className="mt-1 text-2xl sm:text-3xl font-extrabold text-[#171717]">
                {t('Watch on YouTube', 'YouTube पर वीडियो देखें')}
              </h2>
            </div>
            <a
              href={youtubeChannelUrl}
              target="_blank"
              rel="noreferrer"
              className="self-start sm:self-auto inline-flex items-center gap-2 rounded-lg bg-[#FF0000] px-4 py-2 text-xs sm:text-sm font-bold text-white hover:opacity-90 transition-opacity"
            >
              <Play className="h-4 w-4 fill-current" />
              {t('Visit YouTube Channel', 'YouTube चैनल खोलें')}
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </div>

          {youtubeVideos.length > 0 ? (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {youtubeVideos.map((vid, idx) => {
                const thumb = getYouTubeThumbnailUrl(vid.url);
                return (
                  <a
                    key={`${vid.url}-${idx}`}
                    href={vid.url}
                    target="_blank"
                    rel="noreferrer"
                    className="group overflow-hidden rounded-xl border border-neutral-200 bg-white shadow-xs hover:border-[#FF0000] transition-colors flex flex-col"
                  >
                    <div className="relative aspect-video w-full bg-[#171717] overflow-hidden">
                      {thumb ? (
                        <img
                          src={thumb}
                          alt={vid.title}
                          loading="lazy"
                          className="h-full w-full object-cover group-hover:scale-105 transition-transform duration-300"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center text-white">
                          <Play className="h-10 w-10 text-[#FF0000]" />
                        </div>
                      )}
                      <span className="absolute inset-0 flex items-center justify-center bg-black/25 group-hover:bg-black/35 transition-colors">
                        <span className="flex h-12 w-12 items-center justify-center rounded-full bg-[#FF0000] text-white shadow-lg group-hover:scale-110 transition-transform">
                          <Play className="h-5 w-5 fill-current ml-0.5" />
                        </span>
                      </span>
                    </div>
                    <div className="p-4 flex-1 flex flex-col justify-between gap-2">
                      <div>
                        {vid.category && (
                          <span className="text-[11px] font-bold uppercase text-[#F4510B]">
                            {vid.category}
                          </span>
                        )}
                        <h3 className="text-sm font-extrabold text-[#171717] leading-snug line-clamp-2 group-hover:text-[#FF0000] transition-colors">
                          {vid.title}
                        </h3>
                      </div>
                      <span className="inline-flex items-center gap-1 text-xs font-bold text-[#FF0000]">
                        {t('Watch on YouTube', 'YouTube पर देखें')}
                        <ExternalLink className="h-3 w-3" />
                      </span>
                    </div>
                  </a>
                );
              })}
            </div>
          ) : (
            <a
              href={youtubeChannelUrl}
              target="_blank"
              rel="noreferrer"
              className="group flex flex-col sm:flex-row sm:items-center gap-4 sm:gap-5 rounded-2xl border border-neutral-200 bg-white p-4 sm:p-5 hover:border-[#FF0000] hover:shadow-sm transition-all"
            >
              <div className="flex h-24 sm:h-20 w-full sm:w-44 shrink-0 items-center justify-center gap-3 rounded-xl bg-[#171717] px-3 relative overflow-hidden">
                <img
                  src="/images/tzp-logo.jpg"
                  alt="Tech Zen पाठशाला Logo"
                  className="h-11 w-11 rounded-lg object-cover border border-white/20"
                />
                <span className="flex h-11 w-11 items-center justify-center rounded-full bg-[#FF0000] text-white shadow-lg group-hover:scale-110 transition-transform">
                  <Play className="h-5 w-5 fill-current ml-0.5" />
                </span>
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-[11px] font-bold uppercase tracking-wide text-[#FF0000]">
                  {t('Official Channel', 'आधिकारिक चैनल')}
                </p>
                <h3 className="text-base sm:text-lg font-extrabold text-[#171717] mt-0.5">
                  Tech Zen पाठशाला (TZP) — YouTube
                </h3>
                <p className="text-xs sm:text-sm text-neutral-600 mt-1">
                  {t(
                    'Watch computer tutorials, practical lessons and institute updates directly on our YouTube channel.',
                    'हमारे YouTube चैनल पर कंप्यूटर ट्यूटोरियल, प्रैक्टिकल क्लास और संस्थान के अपडेट सीधे देखें।'
                  )}
                </p>
              </div>
              <span className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#FF0000] px-4 py-2.5 text-xs font-bold text-white shrink-0 group-hover:bg-[#d90000] transition-colors">
                {t('Open Channel', 'चैनल खोलें')}
                <ExternalLink className="h-3.5 w-3.5" />
              </span>
            </a>
          )}
        </div>
      </section>

      {/* 8. ORANGE CTA BANNER */}
      <section className="bg-gradient-to-r from-[#F4510B] to-[#FF7A00] text-white py-9 sm:py-11">
        <div className="tzp-container flex flex-col sm:flex-row sm:items-center sm:justify-between gap-5">
          <div className="flex items-center gap-4">
            <span className="hidden sm:flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-white/15">
              <Monitor className="h-8 w-8 text-[#FFC928]" />
            </span>
            <div>
              <h2 className="text-xl sm:text-2xl font-extrabold leading-tight">
                {t('Build Your Skills for a Better Future', 'बेहतर भविष्य के लिए अपने कौशल निखारें')}
              </h2>
              <p className="text-xs sm:text-sm text-white/90 mt-1">
                {t(
                  'Apply online for Computer Courses or Class 1–10 Coaching Classes at Tech Zen पाठशाला (TZP).',
                  'Tech Zen पाठशाला (TZP) में कंप्यूटर कोर्सेज या कक्षा 1–10 कोचिंग के लिए ऑनलाइन आवेदन करें।'
                )}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2.5 shrink-0">
            <Link
              to="/admission"
              className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 rounded-lg bg-white px-5 py-3 text-sm font-extrabold text-[#F4510B] hover:bg-[#FFF8EB] transition-colors"
            >
              {t('Online Admission', 'ऑनलाइन एडमिशन')}
              <ArrowRight className="h-4 w-4" />
            </Link>
            <a
              href={buildWhatsAppLink(
                contact.whatsapp_number,
                t(
                  'Hello! I would like admission details for Tech Zen Pathshala (TZP).',
                  'नमस्ते! मुझे Tech Zen पाठशाला (TZP) में एडमिशन की जानकारी चाहिए।'
                )
              )}
              target="_blank"
              rel="noreferrer"
              className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 rounded-lg border-2 border-white/80 px-4 py-2.5 text-sm font-bold text-white hover:bg-white/10 transition-colors"
            >
              <MessageCircle className="h-4 w-4" />
              WhatsApp
            </a>
          </div>
        </div>
      </section>

      {/* 9. CONTACT & SOCIAL */}
      <section className="py-8 sm:py-10 bg-white border-t border-neutral-200">
        <div className="tzp-container space-y-5">
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border border-neutral-200 bg-[#F5F5F5]/60 p-4">
              <div className="flex items-center gap-2 text-[#F4510B] mb-1.5">
                <Phone className="h-4 w-4" />
                <span className="text-xs font-bold uppercase tracking-wide text-neutral-600">
                  {t('Call Us', 'कॉल करें')}
                </span>
              </div>
              <div className="flex flex-col text-sm font-extrabold text-[#171717]">
                <a href={`tel:${contact.phone_number}`} className="hover:text-[#F4510B]">
                  {contact.phone_number}
                </a>
                <a href={`tel:${SECONDARY_PHONE}`} className="hover:text-[#F4510B]">
                  {SECONDARY_PHONE}
                </a>
              </div>
            </div>

            <a
              href={buildWhatsAppLink(
                contact.whatsapp_number,
                t('Hello! I have an enquiry about Tech Zen Pathshala.', 'नमस्ते! मुझे जानकारी चाहिए।')
              )}
              target="_blank"
              rel="noreferrer"
              className="rounded-xl border border-neutral-200 bg-[#F5F5F5]/60 p-4 hover:border-[#16A34A] transition-colors"
            >
              <div className="flex items-center gap-2 text-[#16A34A] mb-1.5">
                <MessageCircle className="h-4 w-4" />
                <span className="text-xs font-bold uppercase tracking-wide text-neutral-600">
                  WhatsApp
                </span>
              </div>
              <p className="text-sm font-extrabold text-[#171717]">{contact.whatsapp_number}</p>
              <p className="text-xs text-neutral-600 mt-0.5">
                {t('Chat for course enquiry →', 'कोर्स पूछताछ के लिए चैट करें →')}
              </p>
            </a>

            <a
              href={`mailto:${contact.email}`}
              className="rounded-xl border border-neutral-200 bg-[#F5F5F5]/60 p-4 hover:border-[#F4510B] transition-colors"
            >
              <div className="flex items-center gap-2 text-[#F4510B] mb-1.5">
                <Mail className="h-4 w-4" />
                <span className="text-xs font-bold uppercase tracking-wide text-neutral-600">
                  {t('Email', 'ईमेल')}
                </span>
              </div>
              <p className="text-xs sm:text-sm font-extrabold text-[#171717] break-all">
                {contact.email}
              </p>
            </a>

            <a
              href={contact.google_maps_link}
              target="_blank"
              rel="noreferrer"
              className="rounded-xl border border-neutral-200 bg-[#FFF8EB] p-4 hover:border-[#F4510B] transition-colors"
            >
              <div className="flex items-center gap-2 text-[#F4510B] mb-1.5">
                <MapPin className="h-4 w-4" />
                <span className="text-xs font-bold uppercase tracking-wide text-neutral-600">
                  {t('Location', 'पता')}
                </span>
              </div>
              <p className="text-xs font-bold text-[#171717] leading-snug">{contact.address}</p>
              <span className="mt-1 inline-flex items-center gap-1 text-[11px] font-bold text-[#F4510B]">
                {t('Get Directions', 'रास्ता देखें')} <ExternalLink className="h-3 w-3" />
              </span>
            </a>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 rounded-xl border border-neutral-200 bg-[#FFF8EB]/70 px-5 py-3.5">
            <p className="text-xs sm:text-sm font-bold text-[#171717]">
              {t('Follow', 'फ़ॉलो करें')}{' '}
              <span className="text-[#F4510B]">Tech Zen पाठशाला (TZP)</span>{' '}
              {t('on social media', 'सोशल मीडिया पर')}
            </p>
            <SocialButtons size="md" />
          </div>
        </div>
      </section>
    </div>
  );
}
