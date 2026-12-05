import React, { useState } from 'react';
import {
  FileText,
  Globe,
  Mail,
  MapPin,
  MessageCircle,
  Phone,
  ShieldCheck,
  Truck,
  X,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { PWAInstallButton } from '../hooks/usePWAInstall';
import { BRAND_LOGO_URL, CATEGORIES } from '../types';
import { formatNaira } from '../utils/format';
import { ContactStrip } from './ContactStrip';
import { SocialLinksRow } from './SocialLinksRow';

type FooterModalType = 'delivery' | 'returns' | 'privacy' | 'terms' | 'refund' | 'contact' | null;

export const Footer: React.FC = () => {
  const { settings, navigate } = useStore();
  const [policyModal, setPolicyModal] = useState<FooterModalType>(null);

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

        <div className="grid grid-cols-1 md:grid-cols-4 gap-8">
          {/* Brand Summary */}
          <div className="space-y-3">
            <h3 className="font-display text-base font-semibold text-white">{settings.storeName}</h3>
            <p className="text-xs text-zinc-400 leading-relaxed">
              Your curated single-store boutique for home &amp; kitchen essentials, baby &amp; kiddies, beauty &amp; wellness, home comfort &amp; power, and luxury fashion.
            </p>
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
                  <button
                    type="button"
                    onClick={() => navigate('shop', { category: cat })}
                    className="hover:text-[#EC4899] transition-colors cursor-pointer text-left"
                  >
                    {cat}
                  </button>
                </li>
              ))}
            </ul>
          </div>

          {/* Customer Care */}
          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[#D4AF37] mb-3">
              Customer Care &amp; Policies
            </h3>
            <ul className="space-y-2.5 text-xs">
              <li>
                <button
                  type="button"
                  onClick={() => setPolicyModal('contact')}
                  className="hover:text-[#EC4899] transition-colors cursor-pointer inline-flex items-center gap-1.5"
                >
                  <Phone className="w-3.5 h-3.5 text-[#D4AF37]" />
                  Contact Us
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => setPolicyModal('delivery')}
                  className="hover:text-[#EC4899] transition-colors cursor-pointer inline-flex items-center gap-1.5"
                >
                  <Truck className="w-3.5 h-3.5 text-[#EC4899]" />
                  Delivery Information
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => setPolicyModal('refund')}
                  className="hover:text-[#EC4899] transition-colors cursor-pointer inline-flex items-center gap-1.5"
                >
                  <ShieldCheck className="w-3.5 h-3.5 text-[#D4AF37]" />
                  Refund &amp; Return Policy
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => setPolicyModal('privacy')}
                  className="hover:text-[#EC4899] transition-colors cursor-pointer inline-flex items-center gap-1.5"
                >
                  <FileText className="w-3.5 h-3.5 text-[#EC4899]" />
                  Privacy Policy
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => setPolicyModal('terms')}
                  className="hover:text-[#EC4899] transition-colors cursor-pointer inline-flex items-center gap-1.5"
                >
                  <FileText className="w-3.5 h-3.5 text-[#D4AF37]" />
                  Terms of Service
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => navigate('tracking')}
                  className="hover:text-[#EC4899] transition-colors cursor-pointer"
                >
                  Track My Order
                </button>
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

        {/* Legal & Socials Bottom Bar */}
        <div className="mt-10 pt-6 border-t border-[#D4AF37]/20 flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-xs">
            <button
              type="button"
              onClick={() => setPolicyModal('privacy')}
              className="text-zinc-300 hover:text-[#EC4899] underline-offset-4 hover:underline cursor-pointer"
            >
              Privacy Policy
            </button>
            <span aria-hidden="true" className="text-zinc-600">·</span>
            <button
              type="button"
              onClick={() => setPolicyModal('terms')}
              className="text-zinc-300 hover:text-[#EC4899] underline-offset-4 hover:underline cursor-pointer"
            >
              Terms of Service
            </button>
            <span aria-hidden="true" className="text-zinc-600">·</span>
            <button
              type="button"
              onClick={() => setPolicyModal('refund')}
              className="text-zinc-300 hover:text-[#EC4899] underline-offset-4 hover:underline cursor-pointer"
            >
              Refund Policy
            </button>
            <span aria-hidden="true" className="text-zinc-600">·</span>
            <button
              type="button"
              onClick={() => setPolicyModal('contact')}
              className="text-zinc-300 hover:text-[#EC4899] underline-offset-4 hover:underline cursor-pointer"
            >
              Contact
            </button>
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

      {/* Policy & Contact Modal */}
      {policyModal && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-black/65 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white text-[#0A0A0A] rounded-3xl max-w-lg w-full max-h-[85vh] overflow-y-auto p-6 sm:p-7 shadow-2xl border border-[#D4AF37]/40">
            <div className="flex items-center justify-between gap-4 pb-3 border-b border-pink-100">
              <h3 className="font-display text-xl font-semibold">
                {policyModal === 'delivery' && 'Delivery Information'}
                {(policyModal === 'returns' || policyModal === 'refund') && 'Refund & Return Policy'}
                {policyModal === 'privacy' && 'Privacy Policy'}
                {policyModal === 'terms' && 'Terms of Service'}
                {policyModal === 'contact' && 'Contact House of Omotuns'}
              </h3>
              <button
                type="button"
                onClick={() => setPolicyModal(null)}
                className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-zinc-400 hover:text-zinc-700 hover:bg-zinc-100 cursor-pointer"
                aria-label="Close modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {policyModal === 'delivery' && (
              <div className="mt-4 space-y-2.5 text-sm text-zinc-600">
                <p>
                  • <strong>Free Delivery</strong> on all orders above{' '}
                  <strong>{formatNaira(settings.freeDeliveryThreshold)}</strong>.
                </p>
                <p>
                  • <strong>Lagos Delivery:</strong> 1–2 business days ({formatNaira(settings.lagosDeliveryFee)}).
                </p>
                <p>
                  • <strong>Interstate Nationwide Delivery:</strong> 2–4 business days (
                  {formatNaira(settings.interstateDeliveryFee)}).
                </p>
                <p>
                  • <strong>Store Pickup:</strong> Free at {settings.pickupAddress}.
                </p>
              </div>
            )}

            {(policyModal === 'returns' || policyModal === 'refund') && (
              <div className="mt-4 space-y-3 text-sm text-zinc-600 leading-relaxed">
                <p>
                  At <strong>House of Omotuns</strong>, your satisfaction is our priority. Eligible items may be returned or exchanged within <strong>7 days</strong> of delivery provided they are unused, unwashed, and in original packaging with tags intact.
                </p>
                <p>
                  <strong>Refund Process:</strong> Once your returned item is inspected and approved, refunds are issued to your original bank account or payment method within 3–5 business days.
                </p>
                <p>
                  <strong>Need assistance?</strong> Call{' '}
                  <a href="tel:+2348083723275" className="text-[#EC4899] font-semibold">
                    +234 808 372 3275
                  </a>{' '}
                  or email{' '}
                  <a href="mailto:houseofomotuns@gmail.com" className="text-[#EC4899] font-semibold">
                    houseofomotuns@gmail.com
                  </a>{' '}
                  with your Order ID.
                </p>
              </div>
            )}

            {policyModal === 'privacy' && (
              <div className="mt-4 space-y-3 text-sm text-zinc-600 leading-relaxed">
                <p>
                  <strong>Information We Collect:</strong> House of Omotuns collects your name, phone number, email address, and delivery address strictly to process, fulfill, and deliver your orders and provide customer support.
                </p>
                <p>
                  <strong>No Data Sharing:</strong> We never sell, rent, or trade your personal information to third parties. Your data is only used to complete your purchases and coordinate delivery.
                </p>
                <p>
                  <strong>Bank Transfer Payments:</strong> All checkout payments are completed via direct Bank Transfer to OMOTUNS BEAUTY WORLD (Moniepoint) with payment receipt verification. We do not collect or store card numbers.
                </p>
                <div className="rounded-2xl bg-[#FFF1F2] border border-pink-100 p-4 text-xs space-y-1">
                  <p className="font-semibold text-[#0A0A0A]">Privacy &amp; Support Contact</p>
                  <p>
                    Call Us:{' '}
                    <a href="tel:+2348083723275" className="text-[#EC4899] font-semibold">
                      +234 808 372 3275
                    </a>
                  </p>
                  <p>
                    WhatsApp:{' '}
                    <a
                      href="https://wa.me/2348026664757"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-emerald-700 font-semibold"
                    >
                      +234 802 666 4757
                    </a>
                  </p>
                  <p>
                    Email:{' '}
                    <a href="mailto:houseofomotuns@gmail.com" className="text-[#EC4899] font-semibold">
                      houseofomotuns@gmail.com
                    </a>
                  </p>
                  <p>
                    Website:{' '}
                    <a
                      href="https://houseofomotuns.com"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[#9A7210] font-semibold"
                    >
                      houseofomotuns.com
                    </a>
                  </p>
                  <p>
                    Address:{' '}
                    <span className="font-semibold text-[#0A0A0A] break-words">
                      {settings.pickupAddress}
                    </span>
                  </p>
                </div>
              </div>
            )}

            {policyModal === 'terms' && (
              <div className="mt-4 space-y-3 text-sm text-zinc-600 leading-relaxed">
                <p>
                  By accessing and placing orders on <strong>House of Omotuns</strong> (houseofomotuns.com), you agree to provide accurate delivery and contact information for order fulfillment.
                </p>
                <p>
                  <strong>Pricing &amp; Payments:</strong> All prices are listed in Nigerian Naira (₦). Orders are paid via Bank Transfer to Moniepoint (5362806791 — OMOTUNS BEAUTY WORLD) with proof of payment uploaded before order verification and dispatch.
                </p>
                <p className="break-words">
                  <strong>Store Address:</strong> {settings.pickupAddress}
                </p>
                <p>
                  <strong>Contact:</strong> For questions regarding these terms, call{' '}
                  <a href="tel:+2348083723275" className="text-[#EC4899] font-semibold">
                    +234 808 372 3275
                  </a>{' '}
                  or write to{' '}
                  <a href="mailto:houseofomotuns@gmail.com" className="text-[#EC4899] font-semibold">
                    houseofomotuns@gmail.com
                  </a>
                  .
                </p>
              </div>
            )}

            {policyModal === 'contact' && (
              <div className="mt-4 space-y-4 text-sm text-zinc-600">
                <p>
                  Need help with an order, sizing, or delivery? Reach our customer care team directly:
                </p>
                <div className="rounded-2xl bg-[#FFF1F2] border border-pink-100 p-4 space-y-2.5">
                  <a
                    href="tel:+2348083723275"
                    className="flex items-center gap-2 font-semibold text-[#0A0A0A] hover:text-[#EC4899]"
                  >
                    <Phone className="w-4 h-4 text-[#EC4899]" />
                    <span>Call Us: +234 808 372 3275</span>
                  </a>
                  <a
                    href="https://wa.me/2348026664757"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center gap-2 font-semibold text-[#0A0A0A] hover:text-emerald-700"
                  >
                    <MessageCircle className="w-4 h-4 text-emerald-600" />
                    <span>WhatsApp: +234 802 666 4757</span>
                  </a>
                  <a
                    href="mailto:houseofomotuns@gmail.com"
                    className="flex items-center gap-2 text-zinc-700 hover:text-[#EC4899]"
                  >
                    <Mail className="w-4 h-4 text-[#9A7210]" />
                    <span>houseofomotuns@gmail.com</span>
                  </a>
                  <a
                    href="https://houseofomotuns.com"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center gap-2 text-zinc-700 hover:text-[#EC4899]"
                  >
                    <Globe className="w-4 h-4 text-[#9A7210]" />
                    <span>houseofomotuns.com</span>
                  </a>
                  <div className="flex items-start gap-2 text-zinc-700 leading-relaxed break-words">
                    <MapPin className="w-4 h-4 text-[#9A7210] shrink-0 mt-0.5" />
                    <span>{settings.pickupAddress}</span>
                  </div>
                </div>
                <div className="pt-1">
                  <p className="text-xs font-semibold text-[#0A0A0A] mb-2 text-center">Official Socials</p>
                  <SocialLinksRow variant="light" />
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={() => setPolicyModal(null)}
              className="mt-6 w-full py-2.5 rounded-xl bg-[#0A0A0A] text-white text-sm font-semibold hover:bg-[#D4AF37] hover:text-[#0A0A0A] transition-colors cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>
      )}
    </footer>
  );
};
