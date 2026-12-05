import React, { useEffect, useState } from 'react';
import { Clock } from 'lucide-react';

function getLagosTimeString(now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Africa/Lagos',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  }).formatToParts(now);

  const getPart = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((p) => p.type === type)?.value ?? '';

  const hour = getPart('hour').padStart(2, '0');
  const minute = getPart('minute').padStart(2, '0');
  const second = getPart('second').padStart(2, '0');
  const dayPeriod = getPart('dayPeriod').toUpperCase();

  return `${hour}:${minute}:${second} ${dayPeriod}`;
}

export const LagosClock: React.FC<{ className?: string }> = ({ className = '' }) => {
  const [time, setTime] = useState<string>(() => getLagosTimeString());

  useEffect(() => {
    const tick = () => setTime(getLagosTimeString());
    tick();
    const intervalId = window.setInterval(tick, 1000);
    return () => window.clearInterval(intervalId);
  }, []);

  return (
    <div
      className={`inline-flex items-center gap-1.5 rounded-full bg-[#0A0A0A]/90 backdrop-blur-md border border-[#D4AF37]/75 px-[8px] py-[4px] shadow-sm whitespace-nowrap ${className}`}
      aria-label={`Lagos Time: ${time}`}
    >
      <Clock className="w-3 h-3 text-[#EC4899] shrink-0" aria-hidden="true" />
      <span className="font-mono text-[11px] sm:text-[13px] font-bold tracking-wide text-[#F5D77F] tabular-nums leading-none">
        {time} <span className="font-sans font-semibold text-[#D4AF37]">- Lagos Time</span>
      </span>
    </div>
  );
};
