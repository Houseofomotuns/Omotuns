import React from 'react';
import { Globe, MessageCircle, Phone } from 'lucide-react';
import { SocialLinksRow } from './SocialLinksRow';

export const ContactStrip: React.FC<{ className?: string; variant?: 'dark' | 'light' }> = ({
  className = '',
  variant = 'dark',
}) => {
  const isLight = variant === 'light';
  const textClass = isLight ? 'text-[#0A0A0A]' : 'text-white';
  const iconClass = isLight ? 'text-[#EC4899]' : 'text-[#D4AF37]';
  const labelClass = isLight ? 'text-[#0A0A0A] font-semibold' : 'text-[#D4AF37] font-medium';
  const hoverClass = isLight ? 'hover:text-[#EC4899]' : 'hover:text-[#D4AF37]';

  return (
    <div className={`space-y-3 ${className}`}>
      <div
        className={`flex flex-wrap items-center justify-center gap-x-6 gap-y-2.5 text-[11px] sm:text-xs ${textClass}`}
      >
        <a
          href="tel:+2348083723275"
          className={`inline-flex items-center justify-center gap-1.5 ${hoverClass} transition-colors whitespace-nowrap`}
        >
          <Phone className={`w-3.5 h-3.5 ${iconClass} shrink-0`} />
          <span>
            <span className={labelClass}>Call:</span> +234 808 372 3275
          </span>
        </a>

        <a
          href="https://wa.me/2348026664757"
          target="_blank"
          rel="noopener noreferrer"
          className={`inline-flex items-center justify-center gap-1.5 ${hoverClass} transition-colors whitespace-nowrap`}
        >
          <MessageCircle className={`w-3.5 h-3.5 ${iconClass} shrink-0`} />
          <span>
            <span className={labelClass}>WhatsApp:</span> +234 802 666 4757
          </span>
        </a>

        <a
          href="https://houseofomotuns.com"
          target="_blank"
          rel="noopener noreferrer"
          className={`inline-flex items-center justify-center gap-1.5 ${hoverClass} transition-colors whitespace-nowrap`}
        >
          <Globe className={`w-3.5 h-3.5 ${iconClass} shrink-0`} />
          <span>
            <span className={labelClass}>Website and App:</span> houseofomotuns.com
          </span>
        </a>
      </div>

      <SocialLinksRow variant={variant} />
    </div>
  );
};
