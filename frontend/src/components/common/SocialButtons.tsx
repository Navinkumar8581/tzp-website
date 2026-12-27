import { useSite } from '../../context/SiteContext';
import { YOUTUBE_URL } from '../../services/constants';

export function SocialButtons({ size = 'sm' }: { size?: 'sm' | 'md' }) {
  const { contact } = useSite();
  const dim = size === 'md' ? 'h-9 w-9' : 'h-6 w-6';
  const iconDim = size === 'md' ? 'h-4 w-4' : 'h-3.5 w-3.5';

  const youtubeHref = contact.social_links?.youtube || YOUTUBE_URL;
  const facebookHref = contact.social_links?.facebook || '';
  const instagramHref = contact.social_links?.instagram || '';

  return (
    <div className="inline-flex items-center gap-1.5">
      {/* YouTube (Verified Live URL) */}
      <a
        href={youtubeHref}
        target="_blank"
        rel="noreferrer"
        aria-label="Tech Zen पाठशाला YouTube Channel"
        title="YouTube — Tech Zen पाठशाला"
        className={`${dim} inline-flex items-center justify-center rounded-md bg-[#FF0000] text-white hover:opacity-90 transition-opacity`}
      >
        <svg viewBox="0 0 24 24" className={iconDim} fill="currentColor" aria-hidden="true">
          <path d="M23.5 6.2a3 3 0 0 0-2.1-2.1C19.5 3.6 12 3.6 12 3.6s-7.5 0-9.4.5A3 3 0 0 0 .5 6.2 31.4 31.4 0 0 0 0 12a31.4 31.4 0 0 0 .5 5.8 3 3 0 0 0 2.1 2.1c1.9.5 9.4.5 9.4.5s7.5 0 9.4-.5a3 3 0 0 0 2.1-2.1A31.4 31.4 0 0 0 24 12a31.4 31.4 0 0 0-.5-5.8ZM9.6 15.6V8.4l6.3 3.6-6.3 3.6Z" />
        </svg>
      </a>

      {/* Facebook */}
      {facebookHref ? (
        <a
          href={facebookHref}
          target="_blank"
          rel="noreferrer"
          aria-label="Tech Zen पाठशाला Facebook"
          title="Facebook — Tech Zen पाठशाला"
          className={`${dim} inline-flex items-center justify-center rounded-md bg-[#1877F2] text-white hover:opacity-90 transition-opacity`}
        >
          <svg viewBox="0 0 24 24" className={iconDim} fill="currentColor" aria-hidden="true">
            <path d="M22 12a10 10 0 1 0-11.6 9.9v-7H7.9V12h2.5V9.8c0-2.5 1.5-3.9 3.8-3.9 1.1 0 2.2.2 2.2.2v2.4h-1.3c-1.2 0-1.6.8-1.6 1.5V12h2.8l-.4 2.9h-2.4v7A10 10 0 0 0 22 12Z" />
          </svg>
        </a>
      ) : (
        <a
          href="/contact"
          aria-label="Facebook (Link via Contact)"
          title="Facebook — Add link in Admin Contact Settings"
          className={`${dim} inline-flex items-center justify-center rounded-md bg-[#1877F2] text-white hover:opacity-90 transition-opacity`}
        >
          <svg viewBox="0 0 24 24" className={iconDim} fill="currentColor" aria-hidden="true">
            <path d="M22 12a10 10 0 1 0-11.6 9.9v-7H7.9V12h2.5V9.8c0-2.5 1.5-3.9 3.8-3.9 1.1 0 2.2.2 2.2.2v2.4h-1.3c-1.2 0-1.6.8-1.6 1.5V12h2.8l-.4 2.9h-2.4v7A10 10 0 0 0 22 12Z" />
          </svg>
        </a>
      )}

      {/* Instagram */}
      {instagramHref ? (
        <a
          href={instagramHref}
          target="_blank"
          rel="noreferrer"
          aria-label="Tech Zen पाठशाला Instagram"
          title="Instagram — Tech Zen पाठशाला"
          className={`${dim} inline-flex items-center justify-center rounded-md bg-gradient-to-tr from-[#F58529] via-[#DD2A7B] to-[#8134AF] text-white hover:opacity-90 transition-opacity`}
        >
          <svg viewBox="0 0 24 24" className={iconDim} fill="none" stroke="currentColor" strokeWidth="2.1" aria-hidden="true">
            <rect x="3" y="3" width="18" height="18" rx="5" />
            <circle cx="12" cy="12" r="4" />
            <circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none" />
          </svg>
        </a>
      ) : (
        <a
          href="/contact"
          aria-label="Instagram (Link via Contact)"
          title="Instagram — Add link in Admin Contact Settings"
          className={`${dim} inline-flex items-center justify-center rounded-md bg-gradient-to-tr from-[#F58529] via-[#DD2A7B] to-[#8134AF] text-white hover:opacity-90 transition-opacity`}
        >
          <svg viewBox="0 0 24 24" className={iconDim} fill="none" stroke="currentColor" strokeWidth="2.1" aria-hidden="true">
            <rect x="3" y="3" width="18" height="18" rx="5" />
            <circle cx="12" cy="12" r="4" />
            <circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none" />
          </svg>
        </a>
      )}
    </div>
  );
}
