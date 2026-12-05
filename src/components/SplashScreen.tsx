import React, { useEffect, useState } from 'react';
import { BRAND_LOGO_URL } from '../types';

export const SplashScreen: React.FC = () => {
  const [visible, setVisible] = useState(true);
  const [fading, setFading] = useState(false);

  useEffect(() => {
    const fadeTimer = setTimeout(() => setFading(true), 900);
    const hideTimer = setTimeout(() => setVisible(false), 1350);
    return () => {
      clearTimeout(fadeTimer);
      clearTimeout(hideTimer);
    };
  }, []);

  if (!visible) return null;

  return (
    <div
      className={`fixed inset-0 z-[80] bg-[#EC4899] flex flex-col items-center justify-center p-6 transition-opacity duration-500 ${
        fading ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
      aria-label="House of Omotuns loading"
    >
      <div className="w-40 h-40 sm:w-48 sm:h-48 rounded-full bg-white p-2 shadow-2xl ring-4 ring-[#D4AF37] flex items-center justify-center overflow-hidden">
        <img
          src={BRAND_LOGO_URL}
          alt="House of Omotuns"
          referrerPolicy="no-referrer"
          className="w-full h-full rounded-full object-contain bg-[#0A0A0A]"
        />
      </div>
      <p className="mt-6 font-display text-lg sm:text-xl font-semibold tracking-wide text-white text-center">
        Shop Smart... Live Stylish...
      </p>
      <div className="mt-3 w-16 h-0.5 bg-[#D4AF37] rounded-full" />
    </div>
  );
};
