interface BrandMarkProps {
  /** Compact mode for the top header; slightly larger for standalone branding */
  size?: 'default' | 'lg';
  className?: string;
}

export function BrandMark({ size = 'default', className = '' }: BrandMarkProps) {
  const iconSize = size === 'lg' ? 'h-11 w-11' : 'h-8 w-8 sm:h-9 sm:w-9';
  const textSize = size === 'lg' ? 'text-[1.75rem]' : 'text-[1.25rem] sm:text-[1.375rem]';

  return (
    <div
      className={`inline-flex items-center gap-3 select-none whitespace-nowrap shrink-0 ${className}`}
      aria-label="PushBattle AI"
    >
      <svg
        viewBox="0 0 40 40"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={`${iconSize} shrink-0`}
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="pb-shield-border" x1="0" y1="0" x2="40" y2="40" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#3B82F6" stopOpacity="0.85" />
            <stop offset="52%" stopColor="#1E293B" stopOpacity="0.7" />
            <stop offset="100%" stopColor="#DC2626" stopOpacity="0.75" />
          </linearGradient>
          <linearGradient id="pb-drive-blue" x1="10" y1="26" x2="26" y2="11" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#1D4ED8" />
            <stop offset="100%" stopColor="#60A5FA" />
          </linearGradient>
        </defs>

        {/* Chamfered athletic arena shield */}
        <path
          d="M9 3H31L37 9V25.5L20 37L3 25.5V9L9 3Z"
          fill="#0B1426"
          stroke="url(#pb-shield-border)"
          strokeWidth="1.5"
        />

        {/* Subtle inner structural angle */}
        <path
          d="M11 6.5H29L33.5 11V24L20 33.2L6.5 24V11L11 6.5Z"
          stroke="#1E293B"
          strokeWidth="0.75"
          strokeOpacity="0.75"
        />

        {/* Blue athletic push-up elevation chevron */}
        <path
          d="M10.5 23.5L20 12.2L25.4 18.6L22.6 20.6L20 17.5L13.8 24.8L10.5 23.5Z"
          fill="url(#pb-drive-blue)"
        />

        {/* Opposing subtle crimson battle strike */}
        <path
          d="M29.5 23.5L26.2 24.8L23.5 21.6L26.3 19.6L29.5 23.5Z"
          fill="#DC2626"
        />

        {/* Clean ground plane balance line */}
        <rect x="11.5" y="26.5" width="17" height="2" rx="0.75" fill="#F8FAFC" fillOpacity="0.9" />
      </svg>

      <span
        className={`font-display ${textSize} font-bold tracking-[0.04em] leading-none text-slate-50`}
      >
        PushBattle <span className="text-[#3B82F6]">AI</span>
      </span>
    </div>
  );
}
