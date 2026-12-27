import { Link, Outlet } from 'react-router-dom';
import { ArrowRight, MessageCircle, Phone } from 'lucide-react';
import { Navbar } from './Navbar';
import { Footer } from './Footer';
import { useSite } from '../../context/SiteContext';
import { buildWhatsAppLink } from '../../services/constants';

export function PublicLayout() {
  const { contact } = useSite();

  return (
    <div className="flex min-h-screen flex-col bg-white pb-16 lg:pb-0">
      <Navbar />
      <main className="flex-1">
        <Outlet />
      </main>
      <Footer />

      {/* Mobile-only Sticky Quick Action Bar */}
      <nav
        aria-label="Quick mobile actions"
        className="fixed bottom-0 inset-x-0 z-40 flex items-center gap-1.5 sm:gap-2 border-t border-neutral-200 bg-white px-2.5 sm:px-3 py-2 shadow-[0_-4px_14px_rgba(23,23,23,0.08)] lg:hidden"
      >
        <a
          href={`tel:${contact.phone_number}`}
          className="flex flex-1 min-w-0 items-center justify-center gap-1 rounded-lg border border-neutral-300 bg-[#F5F5F5] px-2 py-2.5 text-[11px] sm:text-xs font-bold text-[#171717] whitespace-nowrap"
        >
          <Phone className="h-3.5 w-3.5 text-[#F4510B] shrink-0" />
          Call
        </a>
        <a
          href={buildWhatsAppLink(
            contact.whatsapp_number,
            'Hello! I would like information about Tech Zen Pathshala.'
          )}
          target="_blank"
          rel="noreferrer"
          className="flex flex-[1.15] min-w-0 items-center justify-center gap-1 rounded-lg border border-[#FFC928] bg-[#FFF8EB] px-2 py-2.5 text-[11px] sm:text-xs font-bold text-[#171717] whitespace-nowrap"
        >
          <MessageCircle className="h-3.5 w-3.5 text-[#16A34A] shrink-0" />
          WhatsApp
        </a>
        <Link
          to="/admission"
          className="flex-[1.2] min-w-0 inline-flex items-center justify-center gap-1 rounded-lg bg-[#F4510B] px-2 py-2.5 text-[11px] sm:text-xs font-bold text-white whitespace-nowrap"
        >
          Admission
          <ArrowRight className="h-3.5 w-3.5 shrink-0" />
        </Link>
      </nav>
    </div>
  );
}
