import React from 'react';
import {
  BookOpen,
  FileText,
  Globe,
  Info,
  Mail,
  MapPin,
  MessageCircle,
  Phone,
  ShieldCheck,
  Truck,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { PWAInstallButton } from '../hooks/usePWAInstall';
import { AppRoute, BRAND_LOGO_URL, CATEGORIES } from '../types';
import { ContactStrip } from './ContactStrip';

export const Footer: React.FC = () => {
  const { settings, navigate } = useStore();

  const handleLink = (
    e: React.MouseEvent,
    nextRoute: AppRoute,
    options?: { blogSlug?: null; category?: (typeof CATEGORIES)[number] | 'All' }
  ) => {
    e.preventDefault();
    navigate(nextRoute, options);
  };

  return (
    <footer className="bg-[#0A0A0A] text-zinc-300 border-t border-[#D4AF37]/30 pb-20 md:pb-8">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        {/* Centered Brand Emblem (120px wide + email + ContactStrip + Socials) */}
        <div className="flex flex-col items-center text-center pb-10 mb-10 border-b border-[#D4AF37]/25">
          <img
            src={BRAND_LOGO_URL}
            alt="House of Omotuns Logo"
            referrerPolicy="no-referrer"
            className="w-[120px] h-[120px] rounded-full object-contain bg-[#0A0A0A] ring-2 ring-[#D4AF37] shadow-lg"
          />
          <a
            href={`mailto:${settings.contactEmail}`}
            className="mt-4 inline-flex items-center gap-2 text-sm font-medium text-[#D4AF37] hover:text-white transition-colors"
          >
            <Mail className="w-4 h-4" />
            <span>{settings.contactEmail}</span>
          </a>
          <p className="mt-1.5 text-xs text-pink-300 font-medium">{settings.slogan}</p>
          <ContactStrip className="mt-5 w-full max-w-4xl" />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-8">
          {/* Brand Summary & Quick Navigation */}
          <div className="space-y-3">
            <h3 className="font-display text-base font-semibold text-white">{settings.storeName}</h3>
            <p className="text-xs text-zinc-400 leading-relaxed">
              Your curated single-store boutique for home &amp; kitchen essentials, baby &amp; kiddies, beauty &amp; wellness, home comfort &amp; power, and luxury fashion.
            </p>
            <ul className="space-y-1.5 text-xs pt-1">
              <li>
                <a
                  href="/about"
                  onClick={(e) => handleLink(e, 'about')}
                  className="hover:text-[#EC4899] transition-colors inline-flex items-center gap-1.5"
                >
                  <Info className="w-3.5 h-3.5 text-[#D4AF37]" />
                  About House of Omotuns
                </a>
              </li>
              <li>
                <a
                  href="/blog"
                  onClick={(e) => handleLink(e, 'blog', { blogSlug: null })}
                  className="hover:text-[#EC4899] transition-colors inline-flex items-center gap-1.5"
                >
                  <BookOpen className="w-3.5 h-3.5 text-[#EC4899]" />
                  Style &amp; Shopping Journal (Blog)
                </a>
              </li>
            </ul>
            <div className="pt-2">
              <PWAInstallButton variant="footer" />
            </div>
          </div>

          {/* Categories */}
          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[#D4AF37] mb-3">Shop</h3>
            <ul className="space-y-2 text-xs">
              {CATEGORIES.map((cat) => (
                <li key={cat}>
                  <a
                    href="/shop"
                    onClick={(e) => handleLink(e, 'shop', { category: cat })}
                    className="hover:text-[#EC4899] transition-colors text-left block"
                  >
                    {cat}
                  </a>
                </li>
              ))}
            </ul>
          </div>

          {/* Customer Care & Legal Pages */}
          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[#D4AF37] mb-3">
              Customer Care &amp; Policies
            </h3>
            <ul className="space-y-2.5 text-xs">
              <li>
                <a
                  href="/contact"
                  onClick={(e) => handleLink(e, 'contact')}
                  className="hover:text-[#EC4899] transition-colors inline-flex items-center gap-1.5"
                >
                  <Phone className="w-3.5 h-3.5 text-[#D4AF37]" />
                  Contact Us
                </a>
              </li>
              <li>
                <a
                  href="/shipping-and-returns"
                  onClick={(e) => handleLink(e, 'shipping-and-returns')}
                  className="hover:text-[#EC4899] transition-colors inline-flex items-center gap-1.5"
                >
                  <Truck className="w-3.5 h-3.5 text-[#EC4899]" />
                  Shipping &amp; Returns
                </a>
              </li>
              <li>
                <a
                  href="/privacy-policy"
                  onClick={(e) => handleLink(e, 'privacy-policy')}
                  className="hover:text-[#EC4899] transition-colors inline-flex items-center gap-1.5"
                >
                  <FileText className="w-3.5 h-3.5 text-[#EC4899]" />
                  Privacy Policy
                </a>
              </li>
              <li>
                <a
                  href="/cookie-policy"
                  onClick={(e) => handleLink(e, 'cookie-policy')}
                  className="hover:text-[#EC4899] transition-colors inline-flex items-center gap-1.5"
                >
                  <ShieldCheck className="w-3.5 h-3.5 text-[#D4AF37]" />
                  Cookie Policy
                </a>
              </li>
              <li>
                <a
                  href="/terms"
                  onClick={(e) => handleLink(e, 'terms')}
                  className="hover:text-[#EC4899] transition-colors inline-flex items-center gap-1.5"
                >
                  <FileText className="w-3.5 h-3.5 text-[#D4AF37]" />
                  Terms &amp; Conditions
                </a>
              </li>
              <li>
                <a
                  href="/track-order"
                  onClick={(e) => handleLink(e, 'track-order')}
                  className="hover:text-[#EC4899] transition-colors inline-flex items-center gap-1.5"
                >
                  <Truck className="w-3.5 h-3.5 text-[#D4AF37]" />
                  Track Order
                </a>
              </li>
            </ul>
          </div>

          {/* Connect */}
          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[#D4AF37] mb-3">
              Connect With Us
            </h3>
            <div className="space-y-2.5 text-xs">
              <a
                href="tel:+2348083723275"
                className="flex items-center gap-2 hover:text-[#D4AF37] transition-colors"
              >
                <Phone className="w-3.5 h-3.5 text-[#D4AF37]" />
                <span>Need help? Call +234 808 372 3275</span>
              </a>
              <a
                href="https://wa.me/2348026664757"
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-2 hover:text-[#D4AF37] transition-colors"
              >
                <MessageCircle className="w-3.5 h-3.5 text-emerald-400" />
                <span>WhatsApp: +234 802 666 4757</span>
              </a>
              <a
                href={`mailto:${settings.contactEmail}`}
                className="flex items-center gap-2 hover:text-[#D4AF37] transition-colors"
              >
                <Mail className="w-3.5 h-3.5 text-[#EC4899]" />
                <span>{settings.contactEmail}</span>
              </a>
              <a
                href="https://houseofomotuns.com"
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-2 hover:text-[#D4AF37] transition-colors"
              >
                <Globe className="w-3.5 h-3.5 text-[#D4AF37]" />
                <span>houseofomotuns.com</span>
              </a>
              <p className="flex items-start gap-2 text-zinc-400 pt-1 leading-relaxed break-words">
                <MapPin className="w-3.5 h-3.5 text-[#D4AF37] shrink-0 mt-0.5" />
                <span>{settings.pickupAddress}</span>
              </p>
            </div>
          </div>
        </div>

        {/* Legal & Bottom Bar */}
        <div className="mt-10 pt-6 border-t border-[#D4AF37]/20 flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-xs">
            <a
              href="/about"
              onClick={(e) => handleLink(e, 'about')}
              className="text-zinc-300 hover:text-[#EC4899] underline-offset-4 hover:underline"
            >
              About Us
            </a>
            <span aria-hidden="true" className="text-zinc-600">·</span>
            <a
              href="/blog"
              onClick={(e) => handleLink(e, 'blog', { blogSlug: null })}
              className="text-zinc-300 hover:text-[#EC4899] underline-offset-4 hover:underline"
            >
              Blog
            </a>
            <span aria-hidden="true" className="text-zinc-600">·</span>
            <a
              href="/privacy-policy"
              onClick={(e) => handleLink(e, 'privacy-policy')}
              className="text-zinc-300 hover:text-[#EC4899] underline-offset-4 hover:underline"
            >
              Privacy Policy
            </a>
            <span aria-hidden="true" className="text-zinc-600">·</span>
            <a
              href="/cookie-policy"
              onClick={(e) => handleLink(e, 'cookie-policy')}
              className="text-zinc-300 hover:text-[#EC4899] underline-offset-4 hover:underline"
            >
              Cookie Policy
            </a>
            <span aria-hidden="true" className="text-zinc-600">·</span>
            <a
              href="/terms"
              onClick={(e) => handleLink(e, 'terms')}
              className="text-zinc-300 hover:text-[#EC4899] underline-offset-4 hover:underline"
            >
              Terms &amp; Conditions
            </a>
            <span aria-hidden="true" className="text-zinc-600">·</span>
            <a
              href="/shipping-and-returns"
              onClick={(e) => handleLink(e, 'shipping-and-returns')}
              className="text-zinc-300 hover:text-[#EC4899] underline-offset-4 hover:underline"
            >
              Shipping &amp; Returns
            </a>
            <span aria-hidden="true" className="text-zinc-600">·</span>
            <a
              href="/contact"
              onClick={(e) => handleLink(e, 'contact')}
              className="text-zinc-300 hover:text-[#EC4899] underline-offset-4 hover:underline"
            >
              Contact
            </a>
          </div>

          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-zinc-500">
            <p>© {new Date().getFullYear()} {settings.storeName}. All rights reserved.</p>
            <p className="text-center sm:text-right break-words">{settings.pickupAddress}</p>
          </div>

          <div className="pt-3 border-t border-zinc-800/80 text-center text-xs text-zinc-300">
            This Website/App is designed by D.S Olusola{' '}
            <a
              href="https://wa.me/2348060428021"
              target="_blank"
              rel="noopener noreferrer"
              className="text-[#D4AF37] font-bold underline underline-offset-4 hover:text-[#EC4899] transition-colors"
            >
              +2348060428021
            </a>
          </div>
        </div>
      </div>
    </footer>
  );
};
