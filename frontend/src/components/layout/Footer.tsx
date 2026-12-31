import { Link } from 'react-router-dom';
import { ExternalLink, Mail, MapPin, MessageCircle, Phone } from 'lucide-react';
import { TzpLogo } from '../common/TzpLogo';
import { SocialButtons } from '../common/SocialButtons';
import { useSite } from '../../context/SiteContext';
import { useLanguage } from '../../context/LanguageContext';
import { SECONDARY_PHONE, buildWhatsAppLink } from '../../services/constants';

export function Footer() {
  const { contact, content } = useSite();
  const { t } = useLanguage();
  const year = new Date().getFullYear();

  return (
    <footer className="bg-[#171717] text-neutral-200 mt-auto">
      <div className="h-1.5 bg-gradient-to-r from-[#F4510B] via-[#FF7A00] to-[#FFC928]" />
      <div className="tzp-container py-9 lg:py-12">
        <div className="grid grid-cols-1 gap-8 md:grid-cols-2 lg:grid-cols-4">
          <div className="space-y-3.5">
            <TzpLogo dark />
            <p className="text-sm leading-relaxed text-neutral-300">
              {t(
                (content.footer_note as string) || `${contact.institute_type} — ${contact.address}`,
                'कंप्यूटर टेक्नोलॉजी एवं कोचिंग संस्थान — शेरपुर, शिव मंदिर के पास, मुज़फ़्फ़रपुर, बिहार।'
              )}
            </p>
            <p className="text-xs font-medium text-neutral-400">
              {t('Director:', 'निदेशक:')}{' '}
              <span className="text-white font-semibold">{contact.director_name}</span>
            </p>
            <div className="pt-1">
              <SocialButtons size="md" />
            </div>
          </div>

          <div>
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#FFC928] mb-3.5">
              {t('Quick Links', 'त्वरित लिंक')}
            </h3>
            <ul className="space-y-2 text-sm">
              <li>
                <Link to="/computer-courses" className="hover:text-[#FFC928] transition-colors">
                  {t('Computer Courses', 'कंप्यूटर कोर्सेज')}
                </Link>
              </li>
              <li>
                <Link to="/coaching-classes" className="hover:text-[#FFC928] transition-colors">
                  {t('Coaching Classes (1–10)', 'कोचिंग कक्षाएँ (1–10)')}
                </Link>
              </li>
              <li>
                <Link to="/library" className="hover:text-[#FFC928] transition-colors">
                  {t('Free PDF Library', 'मुफ़्त PDF लाइब्रेरी')}
                </Link>
              </li>
              <li>
                <Link to="/gallery" className="hover:text-[#FFC928] transition-colors">
                  {t('Gallery', 'गैलरी')}
                </Link>
              </li>
              <li>
                <Link to="/admission" className="hover:text-[#FFC928] transition-colors">
                  {t('Online Admission', 'ऑनलाइन एडमिशन')}
                </Link>
              </li>
              <li>
                <Link to="/login" className="hover:text-[#FFC928] font-semibold text-[#FFC928] transition-colors">
                  {t('IMS Portal Login', 'IMS पोर्टल लॉगिन')}
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#FFC928] mb-3.5">
              {t('Institute', 'संस्थान')}
            </h3>
            <ul className="space-y-2 text-sm">
              <li>
                <Link to="/about" className="hover:text-[#FFC928] transition-colors">
                  {t('About Us', 'हमारे बारे में')}
                </Link>
              </li>
              <li>
                <Link to="/contact" className="hover:text-[#FFC928] transition-colors">
                  {t('Contact Us', 'संपर्क करें')}
                </Link>
              </li>
              <li>
                <Link to="/privacy-policy" className="hover:text-[#FFC928] transition-colors">
                  {t('Privacy Policy', 'गोपनीयता नीति')}
                </Link>
              </li>
              <li>
                <Link to="/terms" className="hover:text-[#FFC928] transition-colors">
                  {t('Terms & Conditions', 'नियम एवं शर्तें')}
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#FFC928] mb-3.5">
              {t('Contact & Location', 'संपर्क एवं पता')}
            </h3>
            <ul className="space-y-2.5 text-sm">
              <li className="flex items-start gap-2.5">
                <Phone className="h-4 w-4 shrink-0 mt-0.5 text-[#FF7A00]" />
                <div className="flex flex-wrap gap-x-2">
                  <a href={`tel:${contact.phone_number}`} className="hover:text-[#FFC928] font-semibold">
                    {contact.phone_number}
                  </a>
                  <span className="text-neutral-500">/</span>
                  <a href={`tel:${SECONDARY_PHONE}`} className="hover:text-[#FFC928] font-semibold">
                    {SECONDARY_PHONE}
                  </a>
                </div>
              </li>
              <li>
                <a
                  href={buildWhatsAppLink(
                    contact.whatsapp_number,
                    t(
                      'Hello! I would like to know more about Tech Zen Pathshala courses and coaching classes.',
                      'नमस्ते! मुझे Tech Zen पाठशाला के कोर्स और कोचिंग कक्षाओं के बारे में जानकारी चाहिए।'
                    )
                  )}
                  target="_blank"
                  rel="noreferrer"
                  className="flex items-start gap-2.5 hover:text-[#FFC928] transition-colors"
                >
                  <MessageCircle className="h-4 w-4 shrink-0 mt-0.5 text-[#25D366]" />
                  <span>WhatsApp: {contact.whatsapp_number}</span>
                </a>
              </li>
              <li>
                <a
                  href={`mailto:${contact.email}`}
                  className="flex items-start gap-2.5 hover:text-[#FFC928] transition-colors break-all"
                >
                  <Mail className="h-4 w-4 shrink-0 mt-0.5 text-[#FFC928]" />
                  <span>{contact.email}</span>
                </a>
              </li>
              <li className="flex items-start gap-2.5 text-neutral-300">
                <MapPin className="h-4 w-4 shrink-0 mt-0.5 text-[#F4510B]" />
                <div>
                  <p>{contact.address}</p>
                  <a
                    href={contact.google_maps_link}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-1 inline-flex items-center gap-1 text-xs font-bold text-[#FFC928] hover:underline"
                  >
                    {t('Open in Google Maps', 'Google Maps पर देखें')}
                    <ExternalLink className="h-3 w-3" />
                  </a>
                </div>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-8 flex flex-col gap-2 border-t border-white/10 pt-5 text-xs text-neutral-400 sm:flex-row sm:items-center sm:justify-between">
          <p>
            © {year} {contact.institute_name} ({contact.short_name}).{' '}
            {t('All rights reserved.', 'सर्वाधिकार सुरक्षित।')}
          </p>
          <div className="flex flex-wrap items-center gap-4">
            <Link to="/privacy-policy" className="hover:text-white">
              {t('Privacy Policy', 'गोपनीयता नीति')}
            </Link>
            <Link to="/terms" className="hover:text-white">
              {t('Terms', 'नियम')}
            </Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
