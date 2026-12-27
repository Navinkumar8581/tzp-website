import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  GraduationCap,
  Monitor,
  Pause,
  Play,
} from 'lucide-react';
import { useSite } from '../../context/SiteContext';

const AUTO_SLIDE_MS = 3800;

export function HeroHighlightSlider({ logoUrl }: { logoUrl: string }) {
  const { contact } = useSite();
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);

  const slides = [
    {
      key: 'brand',
      badge: 'MUZAFFARPUR, BIHAR',
      title: 'Practical Computer & School Education',
      desc: `Guided by Director ${contact.director_name} — Sherpur, Near Shiv Mandir.`,
      ctaLabel: 'Visit Institute',
      ctaTo: '/contact',
      badgeCls: 'bg-[#FFF8EB] text-[#F4510B] border border-[#F4510B]/20',
      panelBg: 'bg-gradient-to-br from-[#FFF8EB] to-[#FFFFFF]',
      iconWrap: 'bg-white border border-neutral-200',
      barColor: '#F4510B',
      showLogo: true,
    },
    {
      key: 'computer',
      badge: 'COMPUTER COURSES',
      title: 'ADCA, DCA, Tally, Coding & AI',
      desc: 'Hands-on computer lab training for office, accounting and coding careers.',
      ctaLabel: 'Explore Courses',
      ctaTo: '/computer-courses',
      badgeCls: 'bg-[#ECFBF2] text-[#15803D] border border-[#16A34A]/20',
      panelBg: 'bg-gradient-to-br from-[#ECFBF2] to-[#FFFFFF]',
      iconWrap: 'bg-[#16A34A] text-white',
      barColor: '#16A34A',
      showLogo: false,
    },
    {
      key: 'coaching',
      badge: 'COACHING & LIBRARY',
      title: 'Class 1–10 (CBSE & Bihar Board)',
      desc: 'Academic coaching plus free open PDF & PPT notes with zero login.',
      ctaLabel: 'Open Free Library',
      ctaTo: '/library',
      badgeCls: 'bg-[#EEF6FF] text-[#1D4ED8] border border-[#2563EB]/20',
      panelBg: 'bg-gradient-to-br from-[#EEF6FF] to-[#FFFFFF]',
      iconWrap: 'bg-[#2563EB] text-white',
      barColor: '#2563EB',
      showLogo: false,
    },
  ];

  useEffect(() => {
    if (paused) return;
    const id = window.setInterval(() => {
      setIndex((prev) => (prev + 1) % slides.length);
    }, AUTO_SLIDE_MS);
    return () => window.clearInterval(id);
  }, [paused, slides.length]);

  const active = slides[index];
  const prev = () => setIndex((i) => (i - 1 + slides.length) % slides.length);
  const next = () => setIndex((i) => (i + 1) % slides.length);

  return (
    <div
      className="relative w-full max-w-xl overflow-hidden rounded-2xl border-2 border-white bg-white shadow-lg"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      aria-roledescription="carousel"
      aria-label="Tech Zen पाठशाला highlights"
    >
      {/* Compact Animated Slide Body */}
      <div
        key={active.key}
        className={`relative flex items-center gap-4 p-4 sm:p-5 min-h-[144px] sm:min-h-[156px] transition-all duration-500 ${active.panelBg}`}
      >
        {/* Subtle Corner Accent Bar */}
        <span
          aria-hidden="true"
          className="absolute inset-y-0 left-0 w-1.5"
          style={{ backgroundColor: active.barColor }}
        />

        <div className="pl-1.5 shrink-0">
          {active.showLogo ? (
            <div className="rounded-xl bg-white p-1.5 border border-neutral-200 shadow-xs">
              <img
                src={logoUrl}
                alt="Tech Zen पाठशाला Official Shield Logo"
                className="h-24 w-24 sm:h-28 sm:w-28 object-contain"
              />
            </div>
          ) : (
            <div
              className={`flex h-20 w-20 sm:h-24 sm:w-24 items-center justify-center rounded-2xl shadow-sm ${active.iconWrap}`}
            >
              {active.key === 'computer' ? (
                <Monitor className="h-10 w-10" />
              ) : (
                <div className="flex flex-col items-center gap-0.5">
                  <GraduationCap className="h-8 w-8" />
                  <BookOpen className="h-4 w-4 text-[#FFC928]" />
                </div>
              )}
            </div>
          )}
        </div>

        <div className="min-w-0 flex-1 space-y-1.5 text-left">
          <span
            className={`inline-block rounded-full px-2.5 py-0.5 text-[10px] font-extrabold tracking-wide ${active.badgeCls}`}
          >
            {active.badge}
          </span>
          <h2 className="text-[15px] sm:text-lg font-extrabold text-[#171717] leading-snug line-clamp-2">
            {active.title}
          </h2>
          <p className="text-[11.5px] sm:text-xs text-neutral-600 leading-relaxed line-clamp-2">
            {active.desc}
          </p>
          <Link
            to={active.ctaTo}
            className="inline-flex items-center gap-1 text-xs font-extrabold text-[#F4510B] hover:underline pt-0.5"
          >
            {active.ctaLabel}
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>

      {/* Slim Footer Control Strip */}
      <div className="flex items-center justify-between gap-2 border-t border-neutral-200 bg-white px-4 py-2">
        <div className="flex items-center gap-1.5" role="tablist" aria-label="Choose slide">
          {slides.map((s, i) => (
            <button
              key={s.key}
              type="button"
              role="tab"
              aria-selected={i === index}
              aria-label={`Show slide ${i + 1}`}
              onClick={() => setIndex(i)}
              className={`h-2 rounded-full transition-all duration-300 cursor-pointer ${
                i === index ? 'w-6 bg-[#F4510B]' : 'w-2 bg-neutral-300 hover:bg-neutral-400'
              }`}
            />
          ))}
          <span className="ml-1.5 text-[10.5px] font-bold text-neutral-500">
            {index + 1}/{slides.length}
          </span>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setPaused((p) => !p)}
            aria-label={paused ? 'Play slider' : 'Pause slider'}
            title={paused ? 'Auto-play ON' : 'Pause auto-play'}
            className="inline-flex h-6 w-6 items-center justify-center rounded-md border border-neutral-200 bg-white text-neutral-600 hover:border-[#F4510B] hover:text-[#F4510B] cursor-pointer"
          >
            {paused ? <Play className="h-3 w-3" /> : <Pause className="h-3 w-3" />}
          </button>
          <button
            type="button"
            onClick={prev}
            aria-label="Previous slide"
            className="inline-flex h-6 w-6 items-center justify-center rounded-md border border-neutral-200 bg-white text-[#171717] hover:border-[#F4510B] cursor-pointer"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={next}
            aria-label="Next slide"
            className="inline-flex h-6 w-6 items-center justify-center rounded-md border border-neutral-200 bg-white text-[#171717] hover:border-[#F4510B] cursor-pointer"
          >
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Slim Auto-Progress Indicator */}
      <div className="h-1 w-full bg-neutral-100 overflow-hidden">
        <div
          key={`${index}-${paused}`}
          className="h-full bg-[#F4510B]"
          style={{
            width: paused ? '100%' : undefined,
            animation: paused ? 'none' : `tzpSlideProgress ${AUTO_SLIDE_MS}ms linear forwards`,
          }}
        />
      </div>
    </div>
  );
}
