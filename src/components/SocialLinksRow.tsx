import React from 'react';

export const SocialLinksRow: React.FC<{
  variant?: 'dark' | 'light';
  className?: string;
}> = ({ variant = 'dark', className = '' }) => {
  const isLight = variant === 'light';
  const textClass = isLight ? 'text-[#0A0A0A]' : 'text-zinc-200';
  const labelClass = isLight ? 'text-[#0A0A0A] font-semibold' : 'text-[#D4AF37] font-semibold';
  const hoverClass = isLight ? 'hover:text-[#EC4899]' : 'hover:text-[#D4AF37]';
  const dividerClass = isLight ? 'text-pink-300' : 'text-zinc-600';

  return (
    <div
      className={`flex flex-wrap items-center justify-center gap-x-2.5 gap-y-2 text-[11px] sm:text-xs ${textClass} ${className}`}
    >
      {/* Facebook */}
      <a
        href="https://facebook.com/Houseofomotuns"
        target="_blank"
        rel="noopener noreferrer"
        className={`inline-flex items-center gap-1.5 ${hoverClass} transition-colors whitespace-nowrap`}
      >
        <span
          className="w-5 h-5 rounded-full bg-[#1877F2] text-white inline-flex items-center justify-center shrink-0"
          aria-hidden="true"
        >
          <svg viewBox="0 0 24 24" className="w-3.5 h-3.5 fill-current">
            <path d="M15.12 5.32H17V2.14A26.11 26.11 0 0 0 14.26 2c-2.72 0-4.58 1.66-4.58 4.7v2.62H6.61v3.56h3.07V22h3.68v-9.12h3.06l.46-3.56h-3.52V7.05c0-1.05.29-1.73 1.76-1.73z" />
          </svg>
        </span>
        <span>
          <span className={labelClass}>Facebook:-</span> @Houseofomotuns
        </span>
      </a>

      <span aria-hidden="true" className={dividerClass}>|</span>

      {/* Instagram */}
      <a
        href="https://instagram.com/houseofomotunss"
        target="_blank"
        rel="noopener noreferrer"
        className={`inline-flex items-center gap-1.5 ${hoverClass} transition-colors whitespace-nowrap`}
      >
        <span
          className="w-5 h-5 rounded-md inline-flex items-center justify-center shrink-0 text-white"
          style={{
            background:
              'radial-gradient(circle at 30% 107%, #fdf497 0%, #fdf497 5%, #fd5949 45%, #d6249f 60%, #285AEB 90%)',
          }}
          aria-hidden="true"
        >
          <svg viewBox="0 0 24 24" className="w-3.5 h-3.5 fill-none stroke-current" strokeWidth="2">
            <rect x="3" y="3" width="18" height="18" rx="5" ry="5" />
            <circle cx="12" cy="12" r="4" />
            <circle cx="17.5" cy="6.5" r="1" className="fill-current stroke-none" />
          </svg>
        </span>
        <span>
          <span className={labelClass}>Instagram:-</span> @houseofomotunss
        </span>
      </a>

      <span aria-hidden="true" className={dividerClass}>|</span>

      {/* X */}
      <a
        href="https://x.com/Houseofomotuns"
        target="_blank"
        rel="noopener noreferrer"
        className={`inline-flex items-center gap-1.5 ${hoverClass} transition-colors whitespace-nowrap`}
      >
        <span
          className="w-5 h-5 rounded-md bg-black text-white border border-zinc-700 inline-flex items-center justify-center shrink-0"
          aria-hidden="true"
        >
          <svg viewBox="0 0 24 24" className="w-3 h-3 fill-current">
            <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
          </svg>
        </span>
        <span>
          <span className={labelClass}>X:-</span> @Houseofomotuns
        </span>
      </a>

      <span aria-hidden="true" className={dividerClass}>|</span>

      {/* TikTok */}
      <a
        href="https://tiktok.com/@Houseofomotuns"
        target="_blank"
        rel="noopener noreferrer"
        className={`inline-flex items-center gap-1.5 ${hoverClass} transition-colors whitespace-nowrap`}
      >
        <span
          className="w-5 h-5 rounded-md bg-black border border-zinc-700 inline-flex items-center justify-center shrink-0"
          aria-hidden="true"
        >
          <svg viewBox="0 0 24 24" className="w-3.5 h-3.5">
            <path
              fill="#25F4EE"
              d="M16.6 5.82s.51.5 0 0A4.28 4.28 0 0 1 15.54 3h-3.09v12.4a2.59 2.59 0 0 1-2.59 2.5c-1.42 0-2.6-1.16-2.6-2.6 0-1.72 1.66-3.01 3.37-2.48V9.66c-3.45-.46-6.47 2.22-6.47 5.64 0 3.33 2.76 5.7 5.69 5.7 3.14 0 5.69-2.55 5.69-5.7V9.01a7.35 7.35 0 0 0 4.3 1.38V7.3s-1.88.09-3.24-1.48z"
              transform="translate(-0.7 -0.4)"
            />
            <path
              fill="#FE2C55"
              d="M16.6 5.82s.51.5 0 0A4.28 4.28 0 0 1 15.54 3h-3.09v12.4a2.59 2.59 0 0 1-2.59 2.5c-1.42 0-2.6-1.16-2.6-2.6 0-1.72 1.66-3.01 3.37-2.48V9.66c-3.45-.46-6.47 2.22-6.47 5.64 0 3.33 2.76 5.7 5.69 5.7 3.14 0 5.69-2.55 5.69-5.7V9.01a7.35 7.35 0 0 0 4.3 1.38V7.3s-1.88.09-3.24-1.48z"
              transform="translate(0.7 0.4)"
            />
            <path
              fill="#FFFFFF"
              d="M16.6 5.82s.51.5 0 0A4.28 4.28 0 0 1 15.54 3h-3.09v12.4a2.59 2.59 0 0 1-2.59 2.5c-1.42 0-2.6-1.16-2.6-2.6 0-1.72 1.66-3.01 3.37-2.48V9.66c-3.45-.46-6.47 2.22-6.47 5.64 0 3.33 2.76 5.7 5.69 5.7 3.14 0 5.69-2.55 5.69-5.7V9.01a7.35 7.35 0 0 0 4.3 1.38V7.3s-1.88.09-3.24-1.48z"
            />
          </svg>
        </span>
        <span>
          <span className={labelClass}>TikTok:-</span> @Houseofomotuns
        </span>
      </a>
    </div>
  );
};
