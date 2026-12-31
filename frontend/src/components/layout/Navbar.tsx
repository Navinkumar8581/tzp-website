import { useState } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { ArrowRight, LogIn, MapPin, Menu, Moon, Phone, Sun, X } from 'lucide-react';
import { TzpLogo } from '../common/TzpLogo';
import { SocialButtons } from '../common/SocialButtons';
import { useSite } from '../../context/SiteContext';
import { useTheme } from '../../context/ThemeContext';

const NAV_LINKS = [
  { to: '/', label: 'Home' },
  { to: '/computer-courses', label: 'Computer Courses' },
  { to: '/coaching-classes', label: 'Coaching' },
  { to: '/library', label: 'Library' },
  { to: '/gallery', label: 'Gallery' },
  { to: '/about', label: 'About' },
  { to: '/contact', label: 'Contact' },
];

export function Navbar() {
  const [open, setOpen] = useState(false);
  const { contact, announcements } = useSite();
  const { theme, toggleTheme } = useTheme();

  return (
    <header className="sticky top-0 z-40 bg-white border-b border-neutral-200">
      {/* Optional Announcement Strip */}
      {announcements.length > 0 && (
        <div className="bg-[#FFF8EB] border-b border-[#FFC928]/50 text-[#171717] text-xs">
          <div className="tzp-container flex items-center justify-center gap-2 py-1.5 text-center">
            <span className="inline-block h-1.5 w-1.5 rounded-full bg-[#F4510B]" />
            <span className="font-semibold truncate">{announcements[0].title}</span>
            {announcements[0].link_url &&
              /^(https?:\/\/|\/)/i.test(announcements[0].link_url.trim()) && (
                <a
                  href={announcements[0].link_url.trim()}
                  rel="noreferrer"
                  className="underline text-[#F4510B] font-bold shrink-0"
                >
                  View
                </a>
              )}
          </div>
        </div>
      )}

      {/* Main Navigation Bar */}
      <div className="tzp-container flex h-[62px] sm:h-[72px] items-center justify-between gap-3">
        <Link to="/" onClick={() => setOpen(false)} aria-label="Tech Zen पाठशाला Home">
          <TzpLogo />
        </Link>

        {/* Desktop Nav */}
        <nav className="hidden lg:flex items-center gap-1" aria-label="Primary navigation">
          {NAV_LINKS.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/'}
              className={({ isActive }) =>
                `rounded-lg px-2.5 xl:px-3 py-2 text-[12.5px] xl:text-[13.5px] font-semibold transition-colors whitespace-nowrap ${
                  isActive
                    ? 'tzp-nav-active bg-[#F4510B] text-white'
                    : 'tzp-nav-link text-[#171717] hover:bg-[#FFF8EB] hover:text-[#F4510B]'
                }`
              }
            >
              {item.label}
            </NavLink>
          ))}
        </nav>

        {/* Desktop Right Actions */}
        <div className="hidden lg:flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            title={theme === 'dark' ? 'Light Mode' : 'Dark Mode'}
            className="tzp-theme-btn inline-flex h-9 w-9 items-center justify-center rounded-lg border border-neutral-300 bg-white text-[#171717] hover:border-[#F4510B] transition-colors cursor-pointer"
          >
            {theme === 'dark' ? (
              <Sun className="h-4 w-4 text-[#FFC928]" />
            ) : (
              <Moon className="h-4 w-4 text-[#F4510B]" />
            )}
          </button>

          <a
            href={`tel:${contact.phone_number}`}
            className="hidden xl:inline-flex items-center gap-1.5 rounded-full border border-neutral-300 bg-white px-3.5 py-2 text-[13px] font-bold text-[#171717] hover:border-[#F4510B] transition-colors whitespace-nowrap"
            title="Call Tech Zen पाठशाला"
          >
            <Phone className="h-3.5 w-3.5 text-[#F4510B]" />
            {contact.phone_number}
          </a>

          <Link
            to="/login"
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#101C3A] px-3.5 xl:px-4 py-2 text-[13px] font-bold text-white hover:bg-[#192A56] transition-colors whitespace-nowrap"
          >
            <LogIn className="h-4 w-4 text-[#FFC928]" />
            Portal Login
          </Link>

          <Link
            to="/admission"
            className="tzp-cta-btn inline-flex items-center gap-1.5 rounded-lg bg-[#F4510B] px-3.5 xl:px-4 py-2 text-[13px] font-bold text-white hover:bg-[#D94506] transition-colors whitespace-nowrap"
          >
            Admission
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        {/* Mobile Actions: Portal Login + Dark Mode Toggle + Orange Hamburger */}
        <div className="flex lg:hidden items-center gap-1.5 shrink-0">
          <Link
            to="/login"
            onClick={() => setOpen(false)}
            className="inline-flex h-10 items-center gap-1 rounded-lg bg-[#101C3A] px-2.5 text-xs font-bold text-white hover:bg-[#192A56] transition-colors"
          >
            <LogIn className="h-3.5 w-3.5 text-[#FFC928]" />
            Login
          </Link>
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            title={theme === 'dark' ? 'Light Mode' : 'Dark Mode'}
            className="tzp-theme-btn inline-flex h-10 w-10 items-center justify-center rounded-lg border border-neutral-300 bg-white text-[#171717]"
          >
            {theme === 'dark' ? (
              <Sun className="h-4 w-4 text-[#FFC928]" />
            ) : (
              <Moon className="h-4 w-4 text-[#F4510B]" />
            )}
          </button>
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            className="tzp-cta-btn inline-flex h-10 w-10 items-center justify-center rounded-lg bg-[#F4510B] text-white hover:bg-[#D94506] transition-colors"
            aria-expanded={open}
            aria-label={open ? 'Close menu' : 'Open menu'}
          >
            {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      {open && (
        <div className="lg:hidden border-t border-neutral-200 bg-white shadow-lg">
          <nav className="tzp-container flex flex-col gap-1 py-3" aria-label="Mobile navigation">
            {NAV_LINKS.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                onClick={() => setOpen(false)}
                className={({ isActive }) =>
                  `rounded-lg px-3.5 py-2.5 text-sm font-semibold ${
                    isActive
                      ? 'tzp-nav-active bg-[#F4510B] text-white'
                      : 'tzp-nav-link text-[#171717] hover:bg-[#FFF8EB]'
                  }`
                }
              >
                {item.label}
              </NavLink>
            ))}

            <div className="mt-2 pt-3 border-t border-neutral-200 space-y-2.5">
              <Link
                to="/login"
                onClick={() => setOpen(false)}
                className="flex items-center justify-center gap-2 rounded-lg bg-[#101C3A] px-3 py-2.5 text-xs font-bold text-white hover:bg-[#192A56]"
              >
                <LogIn className="h-4 w-4 text-[#FFC928]" />
                IMS Portal Login (Admin / Teacher / Student / Parent)
              </Link>
              <div className="grid grid-cols-2 gap-2">
                <a
                  href={`tel:${contact.phone_number}`}
                  className="flex items-center justify-center gap-1.5 rounded-lg border border-neutral-300 bg-[#F5F5F5] px-3 py-2.5 text-xs font-bold text-[#171717]"
                >
                  <Phone className="h-3.5 w-3.5 text-[#F4510B]" />
                  {contact.phone_number}
                </a>
                <Link
                  to="/admission"
                  onClick={() => setOpen(false)}
                  className="tzp-cta-btn flex items-center justify-center gap-1.5 rounded-lg bg-[#F4510B] px-3 py-2.5 text-xs font-bold text-white"
                >
                  Admission
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
              <div className="flex items-center justify-between px-1 pt-1">
                <a
                  href={contact.google_maps_link}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-neutral-600 truncate"
                >
                  <MapPin className="h-3.5 w-3.5 text-[#F4510B] shrink-0" />
                  <span className="truncate">Sherpur, Near Shiv Mandir</span>
                </a>
                <SocialButtons size="sm" />
              </div>
            </div>
          </nav>
        </div>
      )}
    </header>
  );
}
