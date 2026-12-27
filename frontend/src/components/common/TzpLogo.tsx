import { useSite } from '../../context/SiteContext';

export function TzpLogo({
  compact = false,
  dark = false,
  size = 'md',
}: {
  compact?: boolean;
  dark?: boolean;
  size?: 'sm' | 'md' | 'lg';
}) {
  const { content } = useSite();
  const logoUrl =
    typeof content.logo_url === 'string' && content.logo_url
      ? content.logo_url
      : '/images/tzp-logo.jpg';

  const imgClass =
    size === 'lg'
      ? 'h-14 w-14 sm:h-16 sm:w-16'
      : size === 'sm'
        ? 'h-8 w-8 sm:h-9 sm:w-9'
        : 'h-9 w-9 sm:h-11 sm:w-11';

  return (
    <span className="inline-flex items-center gap-2 sm:gap-2.5 select-none min-w-0 lg:shrink-0 lg:whitespace-nowrap">
      <img
        src={logoUrl}
        alt="Tech Zen पाठशाला (TZP) Logo"
        className={`${imgClass} shrink-0 rounded-lg object-contain bg-white ${
          dark ? 'p-0.5 ring-1 ring-white/20' : ''
        }`}
      />
      {!compact && (
        <span className="flex flex-col leading-tight min-w-0">
          <span
            className={`text-[14px] sm:text-[18px] font-extrabold tracking-tight truncate ${
              dark ? 'text-white' : 'text-[#171717]'
            }`}
          >
            TECH ZEN{' '}
            <span className={dark ? 'text-[#FFC928]' : 'text-[#F4510B]'}>पाठशाला</span>
          </span>
          <span
            className={`text-[9.5px] sm:text-[11px] font-semibold truncate ${
              dark ? 'text-neutral-300' : 'text-neutral-600'
            }`}
          >
            Computer &amp; Coaching (TZP)
          </span>
        </span>
      )}
    </span>
  );
}
