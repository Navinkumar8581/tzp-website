import { ExternalLink, Mail, MapPin, MessageCircle, Phone, User } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useSite } from '../../context/SiteContext';
import { useLanguage } from '../../context/LanguageContext';
import { SocialButtons } from '../../components/common/SocialButtons';
import { SECONDARY_PHONE, buildWhatsAppLink } from '../../services/constants';
import { usePageMeta } from '../../hooks/usePageMeta';

export function ContactPage() {
  const { contact } = useSite();
  const { t } = useLanguage();

  usePageMeta(
    'Contact Us',
    'Contact Tech Zen पाठशाला (TZP) — Phone: 8581897198, 6207183991, Email: techzenpathshala@gmail.com, Sherpur, Near Shiv Mandir, Muzaffarpur, Bihar.'
  );

  const validEmbedUrl =
    contact.google_maps_embed_url &&
    contact.google_maps_embed_url.startsWith('https://www.google.com/maps/embed')
      ? contact.google_maps_embed_url
      : null;

  return (
    <div className="bg-white">
      <section className="bg-[#FFF8EB] border-b border-[#F2E2C4] py-8 sm:py-12">
        <div className="tzp-container">
          <span className="inline-block rounded-full bg-[#F4510B] px-3 py-1 text-xs font-bold text-white">
            {t('Get in Touch', 'संपर्क में रहें')}
          </span>
          <h1 className="mt-3 text-3xl sm:text-4xl font-extrabold text-[#171717]">
            {t('Contact Us', 'संपर्क करें')}
          </h1>
          <p className="mt-2 max-w-2xl text-sm sm:text-base text-neutral-700">
            {t(
              'Reach out for Computer Courses, Coaching Classes (Class 1–10) or Online Admission details.',
              'कंप्यूटर कोर्सेज, कोचिंग कक्षाओं (कक्षा 1–10) या ऑनलाइन एडमिशन की जानकारी के लिए संपर्क करें।'
            )}
          </p>
        </div>
      </section>

      <section className="py-10 sm:py-14">
        <div className="tzp-container grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="lg:col-span-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="rounded-xl border border-neutral-200 bg-[#F5F5F5]/60 p-5">
              <Phone className="h-6 w-6 text-[#F4510B] mb-2.5" />
              <p className="text-xs font-bold uppercase tracking-wider text-neutral-500">
                {t('Phone Numbers', 'फ़ोन नंबर')}
              </p>
              <div className="mt-1.5 flex flex-col gap-1">
                <a
                  href={`tel:${contact.phone_number}`}
                  className="text-lg font-extrabold text-[#171717] hover:text-[#F4510B]"
                >
                  {contact.phone_number}
                </a>
                <a
                  href={`tel:${SECONDARY_PHONE}`}
                  className="text-lg font-extrabold text-[#171717] hover:text-[#F4510B]"
                >
                  {SECONDARY_PHONE}
                </a>
              </div>
            </div>

            <a
              href={buildWhatsAppLink(
                contact.whatsapp_number,
                t(
                  'Hello! I would like information about Tech Zen Pathshala.',
                  'नमस्ते! मुझे Tech Zen पाठशाला के बारे में जानकारी चाहिए।'
                )
              )}
              target="_blank"
              rel="noreferrer"
              className="rounded-xl border border-neutral-200 bg-[#F5F5F5]/60 p-5 hover:border-[#16A34A] transition-colors"
            >
              <MessageCircle className="h-6 w-6 text-[#16A34A] mb-2.5" />
              <p className="text-xs font-bold uppercase tracking-wider text-neutral-500">WhatsApp</p>
              <p className="mt-1.5 text-lg font-extrabold text-[#171717]">
                {contact.whatsapp_number}
              </p>
              <span className="mt-1 inline-block text-xs font-bold text-[#16A34A]">
                {t('Start WhatsApp Chat →', 'WhatsApp चैट शुरू करें →')}
              </span>
            </a>

            <a
              href={`mailto:${contact.email}`}
              className="rounded-xl border border-neutral-200 bg-[#F5F5F5]/60 p-5 hover:border-[#F4510B] transition-colors sm:col-span-2"
            >
              <Mail className="h-6 w-6 text-[#F4510B] mb-2.5" />
              <p className="text-xs font-bold uppercase tracking-wider text-neutral-500">
                {t('Email', 'ईमेल')}
              </p>
              <p className="mt-1 text-base sm:text-lg font-extrabold text-[#171717] break-all">
                {contact.email}
              </p>
            </a>

            <div className="rounded-xl border border-neutral-200 bg-[#FFF8EB] p-5 sm:col-span-2 space-y-3.5">
              <div className="flex items-start gap-3">
                <User className="h-5 w-5 text-[#F4510B] shrink-0 mt-0.5" />
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-neutral-500">
                    {t('Director', 'निदेशक')}
                  </p>
                  <p className="text-base font-extrabold text-[#171717]">{contact.director_name}</p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <MapPin className="h-5 w-5 text-[#F4510B] shrink-0 mt-0.5" />
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-neutral-500">
                    {t('Full Address', 'पूरा पता')}
                  </p>
                  <p className="text-sm sm:text-base font-semibold text-[#171717]">
                    {contact.address}
                  </p>
                </div>
              </div>
              <div className="pt-2 border-t border-[#F2E2C4] flex items-center justify-between gap-3">
                <span className="text-xs font-bold text-neutral-700">
                  {t('Social Channels', 'सोशल मीडिया')}
                </span>
                <SocialButtons size="md" />
              </div>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="h-full rounded-2xl border border-neutral-200 bg-white p-6 flex flex-col justify-between gap-5">
              <div>
                <h2 className="text-xl font-extrabold text-[#171717]">
                  {t('Location & Directions', 'स्थान और रास्ता')}
                </h2>
                <p className="mt-1.5 text-sm text-neutral-600">{contact.address}</p>
              </div>

              {validEmbedUrl ? (
                <iframe
                  src={validEmbedUrl}
                  title="Tech Zen पाठशाला Location Map"
                  loading="lazy"
                  referrerPolicy="no-referrer-when-downgrade"
                  className="h-72 w-full rounded-xl border border-neutral-200"
                />
              ) : (
                <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-neutral-300 bg-[#FFF8EB]/60 p-8 text-center">
                  <MapPin className="h-9 w-9 text-[#F4510B] mb-2.5" />
                  <p className="text-sm font-extrabold text-[#171717]">{contact.institute_name}</p>
                  <p className="mt-1 text-xs text-neutral-600 max-w-sm">{contact.address}</p>
                  <a
                    href={contact.google_maps_link}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-4 inline-flex items-center gap-2 rounded-lg bg-[#F4510B] px-5 py-2.5 text-sm font-bold text-white hover:bg-[#D94506]"
                  >
                    {t('Open Google Maps', 'Google Maps खोलें')}
                    <ExternalLink className="h-4 w-4" />
                  </a>
                </div>
              )}

              <div className="flex flex-wrap gap-2.5">
                <a
                  href={contact.google_maps_link}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-2 rounded-lg bg-[#F4510B] px-5 py-2.5 text-sm font-bold text-white hover:bg-[#D94506]"
                >
                  {t('Get Directions', 'रास्ता देखें')}
                  <ExternalLink className="h-4 w-4" />
                </a>
                <Link
                  to="/admission"
                  className="inline-flex items-center gap-2 rounded-lg border border-neutral-300 px-5 py-2.5 text-sm font-bold text-[#171717] hover:border-[#F4510B]"
                >
                  {t('Online Admission', 'ऑनलाइन एडमिशन')}
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
