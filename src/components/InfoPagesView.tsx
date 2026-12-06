import React, { useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  Cookie,
  FileText,
  Globe,
  Mail,
  MapPin,
  MessageCircle,
  Phone,
  RotateCcw,
  Send,
  ShieldCheck,
  Sparkles,
  Truck,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { BRAND_LOGO_URL } from '../types';
import { formatNaira } from '../utils/format';

export const AboutPage: React.FC = () => {
  const { settings, navigate } = useStore();

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14 pb-24 md:pb-16 space-y-10">
      <div className="rounded-3xl bg-gradient-to-br from-[#FCE7F3] via-[#FFF1F2] to-white border border-[#D4AF37]/40 p-6 sm:p-10">
        <div className="flex flex-col md:flex-row items-center gap-8">
          <img
            src={BRAND_LOGO_URL}
            alt="House of Omotuns Official Emblem"
            referrerPolicy="no-referrer"
            className="w-28 h-28 sm:w-36 sm:h-36 rounded-full object-contain bg-[#0A0A0A] ring-2 ring-[#D4AF37] shadow-lg shrink-0"
          />
          <div className="text-center md:text-left">
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#9A7210]">
              Our Story &amp; Brand Promise
            </p>
            <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#0A0A0A] mt-1">
              About House of Omotuns
            </h1>
            <p className="mt-3 text-sm sm:text-base text-zinc-700 leading-relaxed">
              Welcome to <strong>House of Omotuns</strong> — your trusted Lagos-based lifestyle and luxury boutique built around one clear promise: <em>Shop Smart... Live Stylish...</em>
            </p>
          </div>
        </div>
      </div>

      <article className="bg-white rounded-3xl border border-pink-100 p-6 sm:p-10 shadow-xs space-y-6 text-sm sm:text-base text-zinc-700 leading-relaxed">
        <section className="space-y-3">
          <h2 className="font-display text-2xl font-semibold text-[#0A0A0A]">
            Who We Are &amp; How We Started
          </h2>
          <p>
            Founded in Lagos State, Nigeria, House of Omotuns was created to solve a common frustration shared by everyday shoppers: finding genuinely stylish, durable fashion pieces alongside dependable household, beauty, and family essentials without paying inflated boutique markups or worrying about unreliable online sellers. Operating from our physical showroom at <strong>{settings.pickupAddress}</strong>, we serve customers both face-to-face in Ojokoro and online across all 36 Nigerian states and the FCT.
          </p>
          <p>
            Every item showcased in our store is handpicked with real Nigerian homes and lifestyles in mind. Whether you are stepping into a boardroom in Victoria Island, preparing fresh family meals at home, picking thoughtful gifts for little ones, or upgrading your daily self-care routine, we believe quality should feel accessible, transparent, and joyful from browsing right down to doorstep delivery.
          </p>
        </section>

        <section className="space-y-3">
          <h2 className="font-display text-2xl font-semibold text-[#0A0A0A]">
            What We Sell Across Our Collections
          </h2>
          <p>
            Our catalog brings together five carefully curated lifestyle departments under one trusted Nigerian storefront:
          </p>
          <ul className="grid sm:grid-cols-2 gap-3 pt-1">
            <li className="rounded-2xl bg-[#FFF1F2]/70 border border-pink-100 p-4">
              <h3 className="font-semibold text-[#0A0A0A] text-sm">Fashion &amp; Accessories</h3>
              <p className="text-xs sm:text-sm text-zinc-600 mt-1">
                Tailored blazer sets, silk wrap dresses, structured handbags, wristwatches, sunglasses, signature caps, heels, and platform sneakers.
              </p>
            </li>
            <li className="rounded-2xl bg-[#FFF1F2]/70 border border-pink-100 p-4">
              <h3 className="font-semibold text-[#0A0A0A] text-sm">Home &amp; Kitchen Appliances</h3>
              <p className="text-xs sm:text-sm text-zinc-600 mt-1">
                Digital air fryers, high-torque blenders, breakfast makers, vacuum food flasks, insulated water bottles, pots, and everyday utensils.
              </p>
            </li>
            <li className="rounded-2xl bg-[#FFF1F2]/70 border border-pink-100 p-4">
              <h3 className="font-semibold text-[#0A0A0A] text-sm">Beauty &amp; Wellness</h3>
              <p className="text-xs sm:text-sm text-zinc-600 mt-1">
                Long-lasting eau de parfum collections, fine fashion jewelry, relaxing body massagers, and practical home blood pressure monitors.
              </p>
            </li>
            <li className="rounded-2xl bg-[#FFF1F2]/70 border border-pink-100 p-4">
              <h3 className="font-semibold text-[#0A0A0A] text-sm">Baby, Kiddies &amp; Home Comfort</h3>
              <p className="text-xs sm:text-sm text-zinc-600 mt-1">
                Back-to-school essentials, educational kiddies tablets, children outfits, plus rechargeable fans, lamps, and backup power banks.
              </p>
            </li>
          </ul>
        </section>

        <section className="space-y-3">
          <h2 className="font-display text-2xl font-semibold text-[#0A0A0A]">
            Why Shoppers Across Nigeria Trust House of Omotuns
          </h2>
          <p>
            Trust begins with transparency. Every product in our boutique lists clear Naira (₦) pricing, real stock availability per color and size, and honest customer reviews submitted by verified buyers. At checkout, payments are handled cleanly via direct Bank Transfer to our official corporate Moniepoint account (<strong>{settings.bankAccountName}</strong>), with receipt upload and rapid admin verification before dispatch.
          </p>
          <p>
            Customers in Lagos can also inspect and collect orders in person for free at our Ojokoro showroom, while nationwide shoppers receive clear tracking updates from payment confirmation right through dispatch and delivery. Need quick sizing guidance or stock confirmation? Our team responds directly via phone (<strong>+234 808 372 3275</strong>), WhatsApp (<strong>+234 802 666 4757</strong>), and email (<strong>{settings.contactEmail}</strong>).
          </p>
        </section>

        <div className="pt-4 border-t border-pink-100 flex flex-wrap gap-3">
          <a
            href="/shop"
            onClick={(e) => {
              e.preventDefault();
              navigate('shop', { category: 'All' });
            }}
            className="min-h-[44px] px-6 rounded-xl bg-[#EC4899] text-white text-sm font-semibold hover:bg-[#D4AF37] hover:text-[#0A0A0A] transition-colors inline-flex items-center gap-2"
          >
            <span>Explore Our Shop</span>
            <ArrowRight className="w-4 h-4" />
          </a>
          <a
            href="/contact"
            onClick={(e) => {
              e.preventDefault();
              navigate('contact');
            }}
            className="min-h-[44px] px-6 rounded-xl bg-[#0A0A0A] text-[#D4AF37] text-sm font-semibold hover:bg-[#D4AF37] hover:text-[#0A0A0A] transition-colors inline-flex items-center gap-2"
          >
            <span>Contact Customer Care</span>
          </a>
        </div>
      </article>
    </div>
  );
};

export const ContactPage: React.FC = () => {
  const { settings, showToast } = useStore();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [submitted, setSubmitted] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !email.trim() || !message.trim()) {
      showToast('Please complete your name, email address, and message.', 'error');
      return;
    }
    setSubmitted(true);
    showToast('Thank you! Your message has been received by House of Omotuns.', 'success');
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14 pb-24 md:pb-16 space-y-8">
      <div className="text-center max-w-2xl mx-auto">
        <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#9A7210]">
          Customer Support &amp; Showroom
        </p>
        <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#0A0A0A] mt-1">
          Contact House of Omotuns
        </h1>
        <p className="mt-2 text-sm sm:text-base text-zinc-600">
          Have questions about product availability, sizing, Lagos delivery, or bulk orders? Send us a message or reach our Lagos team directly.
        </p>
      </div>

      <div className="grid md:grid-cols-12 gap-6 items-start">
        {/* Direct Contact Details */}
        <div className="md:col-span-5 space-y-4">
          <div className="rounded-3xl bg-[#0A0A0A] text-white p-6 border border-[#D4AF37]/40 space-y-4">
            <h2 className="font-display text-xl font-semibold text-[#D4AF37]">
              Reach Us Directly
            </h2>

            <div className="space-y-3 text-sm">
              <a
                href={`mailto:${settings.contactEmail}`}
                className="flex items-start gap-3 text-zinc-200 hover:text-[#EC4899] transition-colors"
              >
                <Mail className="w-4 h-4 text-[#EC4899] shrink-0 mt-1" />
                <div>
                  <p className="text-xs text-zinc-400">Official Email</p>
                  <p className="font-semibold break-all">{settings.contactEmail}</p>
                </div>
              </a>

              <a
                href="https://wa.me/2348026664757"
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-start gap-3 text-zinc-200 hover:text-emerald-400 transition-colors"
              >
                <MessageCircle className="w-4 h-4 text-emerald-400 shrink-0 mt-1" />
                <div>
                  <p className="text-xs text-zinc-400">WhatsApp Concierge</p>
                  <p className="font-semibold">+234 802 666 4757</p>
                </div>
              </a>

              <a
                href="tel:+2348083723275"
                className="flex items-start gap-3 text-zinc-200 hover:text-[#D4AF37] transition-colors"
              >
                <Phone className="w-4 h-4 text-[#D4AF37] shrink-0 mt-1" />
                <div>
                  <p className="text-xs text-zinc-400">Customer Care Phone</p>
                  <p className="font-semibold">+234 808 372 3275</p>
                </div>
              </a>

              <div className="flex items-start gap-3 text-zinc-200">
                <MapPin className="w-4 h-4 text-[#D4AF37] shrink-0 mt-1" />
                <div>
                  <p className="text-xs text-zinc-400">Store &amp; Pickup Address</p>
                  <p className="font-medium leading-relaxed">{settings.pickupAddress}</p>
                </div>
              </div>

              <div className="flex items-start gap-3 text-zinc-200">
                <Clock className="w-4 h-4 text-[#EC4899] shrink-0 mt-1" />
                <div>
                  <p className="text-xs text-zinc-400">Business Hours (WAT)</p>
                  <p className="font-medium">Monday – Saturday: 9:00 AM – 6:00 PM</p>
                  <p className="text-xs text-zinc-400 mt-0.5">
                    Store Pickup Window: 10:00 AM – 5:00 PM · Sunday: Online Orders Open 24/7
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Contact Form */}
        <div className="md:col-span-7 bg-white rounded-3xl border border-pink-100 p-6 sm:p-8 shadow-xs">
          <h2 className="font-display text-2xl font-semibold text-[#0A0A0A] mb-1">
            Send Us a Message
          </h2>
          <p className="text-xs sm:text-sm text-zinc-500 mb-5">
            Fill out the form below and our team will reply promptly during business hours.
          </p>

          {submitted ? (
            <div className="rounded-2xl bg-[#FFF1F2] border border-pink-200 p-6 text-center space-y-3">
              <CheckCircle2 className="w-10 h-10 text-emerald-600 mx-auto" />
              <h3 className="font-display text-xl font-semibold text-[#0A0A0A]">
                Message Received!
              </h3>
              <p className="text-sm text-zinc-600">
                Thank you, <strong>{name}</strong>. We have logged your inquiry for <strong>{email}</strong> and will respond shortly. For instant assistance, you can also chat with us directly on WhatsApp.
              </p>
              <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                <a
                  href={`https://wa.me/2348026664757?text=${encodeURIComponent(
                    `Hello House of Omotuns, my name is ${name} (${email}). ${message}`
                  )}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[42px] px-5 rounded-xl bg-emerald-600 text-white text-xs sm:text-sm font-semibold hover:bg-emerald-700 inline-flex items-center gap-2"
                >
                  <MessageCircle className="w-4 h-4" />
                  <span>Continue on WhatsApp</span>
                </a>
                <button
                  type="button"
                  onClick={() => {
                    setSubmitted(false);
                    setName('');
                    setEmail('');
                    setMessage('');
                  }}
                  className="min-h-[42px] px-5 rounded-xl border border-pink-200 text-xs sm:text-sm font-semibold text-[#0A0A0A] hover:bg-white cursor-pointer"
                >
                  Send Another Message
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label htmlFor="contact-name" className="block text-xs font-semibold text-zinc-700 mb-1.5">
                  Full Name *
                </label>
                <input
                  id="contact-name"
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Enter your full name"
                  className="w-full h-11 px-4 rounded-xl border border-pink-200 text-sm text-[#0A0A0A] focus:outline-none focus:border-[#EC4899]"
                />
              </div>

              <div>
                <label htmlFor="contact-email" className="block text-xs font-semibold text-zinc-700 mb-1.5">
                  Email Address *
                </label>
                <input
                  id="contact-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full h-11 px-4 rounded-xl border border-pink-200 text-sm text-[#0A0A0A] focus:outline-none focus:border-[#EC4899]"
                />
              </div>

              <div>
                <label htmlFor="contact-message" className="block text-xs font-semibold text-zinc-700 mb-1.5">
                  Message *
                </label>
                <textarea
                  id="contact-message"
                  required
                  rows={5}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Tell us how we can help with your order, product question, or delivery..."
                  className="w-full p-4 rounded-xl border border-pink-200 text-sm text-[#0A0A0A] focus:outline-none focus:border-[#EC4899]"
                />
              </div>

              <button
                type="submit"
                className="w-full min-h-[48px] rounded-xl bg-[#EC4899] text-white text-sm font-semibold hover:bg-[#D4AF37] hover:text-[#0A0A0A] transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <Send className="w-4 h-4" />
                <span>Send Message</span>
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};

export const PrivacyPolicyPage: React.FC = () => {
  const { settings, navigate } = useStore();

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14 pb-24 md:pb-16">
      <article className="bg-white rounded-3xl border border-pink-100 p-6 sm:p-10 shadow-xs space-y-6 text-sm sm:text-base text-zinc-700 leading-relaxed">
        <div className="pb-4 border-b border-pink-100">
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#9A7210]">
            Legal &amp; Data Protection
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#0A0A0A] mt-1">
            Privacy Policy
          </h1>
          <p className="text-xs text-zinc-500 mt-2">
            Last Updated: December 2026 · Applies to https://houseofomotuns.com
          </p>
        </div>

        <section className="space-y-2.5">
          <h2 className="font-display text-xl font-semibold text-[#0A0A0A]">
            1. Introduction &amp; Who We Are
          </h2>
          <p>
            At <strong>House of Omotuns</strong> (accessible at <strong>https://houseofomotuns.com</strong>), safeguarding the privacy of our customers and website visitors is one of our highest priorities. This Privacy Policy explains what information we collect when you browse our boutique, place an order, or read our style journal, how we use and protect that data, and the rights available to you.
          </p>
        </section>

        <section className="space-y-2.5">
          <h2 className="font-display text-xl font-semibold text-[#0A0A0A]">
            2. Information We Collect
          </h2>
          <p>
            We collect personal information only when you voluntarily provide it to complete a purchase, create an account, submit a product review, or contact customer support. This may include:
          </p>
          <ul className="list-disc pl-5 space-y-1.5 text-sm">
            <li><strong>Contact &amp; Account Details:</strong> Your full name, email address, and phone number.</li>
            <li><strong>Delivery Details:</strong> Delivery street address, city, Nigerian state, and optional recipient name/phone for gift deliveries.</li>
            <li><strong>Order &amp; Payment Verification Records:</strong> Items ordered, delivery method, and Bank Transfer payment receipt images or PDF files uploaded during checkout for verification. We never collect or store your ATM card PIN or bank login credentials.</li>
            <li><strong>Technical &amp; Usage Logs:</strong> Browser type, device screen format, referring pages, and anonymized session timestamps used solely to keep the storefront fast, mobile-friendly, and secure.</li>
          </ul>
        </section>

        <section className="space-y-2.5">
          <h2 className="font-display text-xl font-semibold text-[#0A0A0A]">
            3. How We Use Your Information
          </h2>
          <p>
            House of Omotuns uses collected information strictly for legitimate retail and site-operation purposes:
          </p>
          <ul className="list-disc pl-5 space-y-1.5 text-sm">
            <li>Processing, verifying, packing, and delivering your orders across Lagos and Nigeria.</li>
            <li>Sending order confirmations, tracking updates, and responding to customer support inquiries via email, phone, or WhatsApp.</li>
            <li>Maintaining your wishlist, shopping bag, and verified customer reviews across devices.</li>
            <li>Preventing fraudulent transactions, verifying bank transfer receipts, and complying with applicable Nigerian legal obligations.</li>
          </ul>
          <p>
            We never sell, rent, or trade your personal contact details to external marketing lists.
          </p>
        </section>

        <section className="space-y-2.5">
          <h2 className="font-display text-xl font-semibold text-[#0A0A0A]">
            4. Cookies &amp; Google AdSense Advertising Cookies
          </h2>
          <p>
            Like most modern retail and editorial websites, House of Omotuns uses browser cookies and local storage to remember your shopping bag, keep you signed in securely, and deliver a responsive user experience.
          </p>
          <p>
            <strong>Google AdSense &amp; Third-Party Vendors:</strong> We partner with <strong>Google AdSense</strong> to display relevant advertisements after approval. Third-party vendors, including Google, use cookies (such as the DoubleClick / Google advertising cookie) to serve ads based on a user&apos;s prior visits to <strong>houseofomotuns.com</strong> or other websites on the internet.
          </p>
          <p>
            Google&apos;s use of advertising cookies enables it and its partners to serve advertisements tailored to your interests. You may opt out of personalized advertising at any time by visiting{' '}
            <a
              href="https://adssettings.google.com"
              target="_blank"
              rel="noopener noreferrer"
              className="text-[#EC4899] font-semibold underline"
            >
              Google Ads Settings
            </a>{' '}
            or by visiting{' '}
            <a
              href="https://www.aboutads.info/choices/"
              target="_blank"
              rel="noopener noreferrer"
              className="text-[#EC4899] font-semibold underline"
            >
              www.aboutads.info
            </a>
            . You can also review our dedicated{' '}
            <a
              href="/cookie-policy"
              onClick={(e) => {
                e.preventDefault();
                navigate('cookie-policy');
              }}
              className="text-[#EC4899] font-semibold underline"
            >
              Cookie Policy
            </a>{' '}
            for browser-level control steps.
          </p>
        </section>

        <section className="space-y-2.5">
          <h2 className="font-display text-xl font-semibold text-[#0A0A0A]">
            5. Data Retention, Security &amp; Your Rights
          </h2>
          <p>
            Order records and customer profiles are stored securely on Google Firebase Cloud Firestore with encrypted HTTPS connections and strict role-based access rules so only you and authorized House of Omotuns store administrators can view your order history.
          </p>
          <p>
            Under applicable data protection principles (including the Nigeria Data Protection Act), you have the right to request access to the personal data we hold about you, ask us to correct inaccurate details, withdraw consent, or request deletion of your account data (subject to statutory order record retention). Children under 13 should not submit personal information without parent or guardian supervision.
          </p>
        </section>

        <section className="rounded-2xl bg-[#FFF1F2] border border-pink-100 p-5 text-sm space-y-1.5">
          <h2 className="font-semibold text-[#0A0A0A]">6. Privacy Contact Information</h2>
          <p>
            If you have questions about this Privacy Policy or want to exercise your data rights, please contact us:
          </p>
          <p><strong>Business Name:</strong> {settings.storeName}</p>
          <p><strong>Address:</strong> {settings.pickupAddress}</p>
          <p>
            <strong>Email:</strong>{' '}
            <a href={`mailto:${settings.contactEmail}`} className="text-[#EC4899] font-semibold">
              {settings.contactEmail}
            </a>
          </p>
          <p><strong>Phone:</strong> +234 808 372 3275 · <strong>WhatsApp:</strong> +234 802 666 4757</p>
        </section>
      </article>
    </div>
  );
};

export const CookiePolicyPage: React.FC = () => {
  const { settings, navigate } = useStore();

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14 pb-24 md:pb-16">
      <article className="bg-white rounded-3xl border border-pink-100 p-6 sm:p-10 shadow-xs space-y-6 text-sm sm:text-base text-zinc-700 leading-relaxed">
        <div className="pb-4 border-b border-pink-100 flex items-start gap-3">
          <Cookie className="w-8 h-8 text-[#EC4899] shrink-0 mt-1" />
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#9A7210]">
              Transparency &amp; Browser Preferences
            </p>
            <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#0A0A0A] mt-0.5">
              Cookie Policy
            </h1>
          </div>
        </div>

        <p>
          This Cookie Policy explains how <strong>House of Omotuns</strong> (https://houseofomotuns.com) uses cookies, web storage, and similar technologies when you visit our website.
        </p>

        <section className="space-y-2">
          <h2 className="font-display text-xl font-semibold text-[#0A0A0A]">
            What Are Cookies?
          </h2>
          <p>
            Cookies are small text files stored in your browser when you visit a website. Along with local browser storage, they help websites keep your shopping bag intact, keep your account signed in, and measure website performance smoothly across pages.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="font-display text-xl font-semibold text-[#0A0A0A]">
            Types of Cookies &amp; Storage We Use
          </h2>
          <ul className="list-disc pl-5 space-y-2 text-sm">
            <li>
              <strong>Essential Storefront Cookies &amp; Storage:</strong> Required for core shopping features such as remembering items in your shopping bag, saving wishlist picks, maintaining Firebase authentication sessions, and remembering your current route.
            </li>
            <li>
              <strong>Performance &amp; Preference Storage:</strong> Helps ensure fast page transitions, offline PWA readiness, and smooth mobile responsiveness.
            </li>
            <li>
              <strong>Advertising Cookies (Google AdSense):</strong> Google and third-party advertising partners may set cookies to deliver relevant ads, limit ad repetition, and measure ad performance once AdSense is active. You can opt out of personalized advertising anytime via{' '}
              <a
                href="https://adssettings.google.com"
                target="_blank"
                rel="noopener noreferrer"
                className="text-[#EC4899] font-semibold underline"
              >
                Google Ads Settings
              </a>
              .
            </li>
          </ul>
        </section>

        <section className="space-y-2">
          <h2 className="font-display text-xl font-semibold text-[#0A0A0A]">
            Managing or Disabling Cookies
          </h2>
          <p>
            You can clear or block cookies through your web browser settings (Google Chrome, Apple Safari, Microsoft Edge, or Mozilla Firefox) at any time. Please note that disabling essential storage may clear saved items in your guest shopping bag.
          </p>
          <p>
            For complete details on how we handle personal data, see our{' '}
            <a
              href="/privacy-policy"
              onClick={(e) => {
                e.preventDefault();
                navigate('privacy-policy');
              }}
              className="text-[#EC4899] font-semibold underline"
            >
              Privacy Policy
            </a>{' '}
            or email{' '}
            <a href={`mailto:${settings.contactEmail}`} className="text-[#EC4899] font-semibold">
              {settings.contactEmail}
            </a>
            .
          </p>
        </section>
      </article>
    </div>
  );
};

export const TermsPage: React.FC = () => {
  const { settings, navigate } = useStore();

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14 pb-24 md:pb-16">
      <article className="bg-white rounded-3xl border border-pink-100 p-6 sm:p-10 shadow-xs space-y-6 text-sm sm:text-base text-zinc-700 leading-relaxed">
        <div className="pb-4 border-b border-pink-100 flex items-start gap-3">
          <FileText className="w-8 h-8 text-[#D4AF37] shrink-0 mt-1" />
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#9A7210]">
              Store Agreement
            </p>
            <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#0A0A0A] mt-0.5">
              Terms &amp; Conditions
            </h1>
            <p className="text-xs text-zinc-500 mt-1">
              Last Updated: December 2026 · House of Omotuns
            </p>
          </div>
        </div>

        <section className="space-y-2">
          <h2 className="font-display text-xl font-semibold text-[#0A0A0A]">
            1. Acceptance of Terms
          </h2>
          <p>
            By accessing or placing an order through <strong>House of Omotuns</strong> (https://houseofomotuns.com), you agree to abide by these Terms &amp; Conditions. If you do not agree with any part of these terms, please refrain from placing orders through the platform.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="font-display text-xl font-semibold text-[#0A0A0A]">
            2. Products, Stock &amp; Pricing in Naira (₦)
          </h2>
          <p>
            All product prices are displayed in Nigerian Naira (₦). We strive to maintain accurate product descriptions, stock levels per color/size, and product images at all times. Because items are popular and available in limited quantities, stock is reserved only once an order is submitted and payment receipt verification is completed.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="font-display text-xl font-semibold text-[#0A0A0A]">
            3. Orders &amp; Bank Transfer Payment Verification
          </h2>
          <p>
            House of Omotuns accepts payment via <strong>Bank Transfer Only</strong> to our official account: <strong>{settings.bankName} — {settings.bankAccountName} ({settings.bankAccountNumber})</strong>. Customers must upload a valid proof of payment (screenshot or PDF transfer receipt) during checkout. Orders remain awaiting verification until our administration team confirms cleared funds in our account.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="font-display text-xl font-semibold text-[#0A0A0A]">
            4. Delivery, Store Pickup &amp; Inspection
          </h2>
          <p>
            Customers are responsible for providing an accurate recipient name, working phone number, and clear delivery address or choosing Store Pickup at <strong>{settings.pickupAddress}</strong>. Please inspect delivered parcels promptly upon arrival and review our{' '}
            <a
              href="/shipping-and-returns"
              onClick={(e) => {
                e.preventDefault();
                navigate('shipping-and-returns');
              }}
              className="text-[#EC4899] font-semibold underline"
            >
              Shipping &amp; Returns Policy
            </a>{' '}
            for timelines and fee schedules.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="font-display text-xl font-semibold text-[#0A0A0A]">
            5. Returns, Exchanges &amp; Refunds
          </h2>
          <p>
            Eligible unused items in original packaging with tags intact may be returned or exchanged within 7 calendar days of delivery. Approved refunds are processed back to the customer&apos;s verified Nigerian bank account within 3 to 5 business days after return inspection.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="font-display text-xl font-semibold text-[#0A0A0A]">
            6. Intellectual Property &amp; Governing Law
          </h2>
          <p>
            All logos, original journal articles, product photography, and storefront copy on houseofomotuns.com belong to House of Omotuns. These terms are governed by the laws of the Federal Republic of Nigeria. For questions, contact{' '}
            <a href={`mailto:${settings.contactEmail}`} className="text-[#EC4899] font-semibold">
              {settings.contactEmail}
            </a>{' '}
            or call <strong>+234 808 372 3275</strong>.
          </p>
        </section>
      </article>
    </div>
  );
};

export const ShippingReturnsPage: React.FC = () => {
  const { settings, navigate } = useStore();

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14 pb-24 md:pb-16 space-y-8">
      <div className="bg-white rounded-3xl border border-pink-100 p-6 sm:p-10 shadow-xs space-y-6 text-sm sm:text-base text-zinc-700 leading-relaxed">
        <div className="pb-4 border-b border-pink-100 flex items-start gap-3">
          <Truck className="w-8 h-8 text-[#EC4899] shrink-0 mt-1" />
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#9A7210]">
              Logistics &amp; Buyer Protection
            </p>
            <h1 className="font-display text-3xl sm:text-4xl font-semibold text-[#0A0A0A] mt-0.5">
              Shipping &amp; Returns Policy
            </h1>
          </div>
        </div>

        <section className="space-y-3">
          <h2 className="font-display text-2xl font-semibold text-[#0A0A0A]">
            Delivery Timelines &amp; Shipping Fees
          </h2>
          <p>
            Orders begin processing immediately after your Bank Transfer receipt is verified and confirmed by our team. We offer clear, predictable shipping options across Nigeria:
          </p>
          <div className="grid sm:grid-cols-3 gap-4 pt-1">
            <div className="rounded-2xl bg-[#FFF1F2] border border-pink-100 p-4 space-y-1">
              <p className="text-xs font-bold uppercase tracking-wider text-[#EC4899]">Lagos &amp; Ifo / Sango</p>
              <p className="text-lg font-bold text-[#0A0A0A] tabular-nums">
                {formatNaira(settings.lagosDeliveryFee)}
              </p>
              <p className="text-xs text-zinc-600">
                Doorstep delivery in <strong>1–2 business days</strong> after payment verification.
              </p>
            </div>
            <div className="rounded-2xl bg-[#FFF1F2] border border-pink-100 p-4 space-y-1">
              <p className="text-xs font-bold uppercase tracking-wider text-[#9A7210]">Interstate Waybill</p>
              <p className="text-lg font-bold text-[#0A0A0A] tabular-nums">
                {formatNaira(settings.interstateDeliveryFee)} + ₦500 park fee
              </p>
              <p className="text-xs text-zinc-600">
                Nationwide park waybill arriving in <strong>2–4 business days</strong> across all states.
              </p>
            </div>
            <div className="rounded-2xl bg-[#0A0A0A] text-white border border-[#D4AF37]/50 p-4 space-y-1">
              <p className="text-xs font-bold uppercase tracking-wider text-[#D4AF37]">Store Pickup &amp; Free Shipping</p>
              <p className="text-lg font-bold text-white tabular-nums">₦0 (Free)</p>
              <p className="text-xs text-zinc-300">
                Free Store Pickup in Ojokoro, plus free delivery on orders above{' '}
                <strong>{formatNaira(settings.freeDeliveryThreshold)}</strong>.
              </p>
            </div>
          </div>
          <p className="text-sm text-zinc-600">
            <strong>Store Pickup Location:</strong> {settings.pickupAddress} (Monday–Saturday, 10:00 AM – 5:00 PM WAT). Bring your Order Reference number when collecting.
          </p>
        </section>

        <section className="space-y-3 pt-2">
          <div className="flex items-center gap-2">
            <RotateCcw className="w-5 h-5 text-[#EC4899]" />
            <h2 className="font-display text-2xl font-semibold text-[#0A0A0A]">
              7-Day Return, Exchange &amp; Refund Process
            </h2>
          </div>
          <p>
            Your satisfaction matters to us. If an item arrives damaged, defective, or in the wrong size/color compared to what you ordered, notify us within <strong>7 days</strong> of delivery:
          </p>
          <ol className="list-decimal pl-5 space-y-2 text-sm">
            <li>
              Contact us via WhatsApp (<strong>+234 802 666 4757</strong>), call <strong>+234 808 372 3275</strong>, or email{' '}
              <a href={`mailto:${settings.contactEmail}`} className="text-[#EC4899] font-semibold">
                {settings.contactEmail}
              </a>{' '}
              with your Order ID and clear photos of the item.
            </li>
            <li>
              Returned items must be unused, unwashed, and kept in original packaging with all tags and accessories intact.
            </li>
            <li>
              Once our team inspects and approves the return at our Lagos showroom, we will either dispatch your replacement right away or issue a full refund to your Nigerian bank account within <strong>3–5 business days</strong>.
            </li>
          </ol>
          <p className="text-xs text-zinc-500">
            For personal hygiene reasons, opened perfumes and intimate beauty items cannot be returned unless damaged on arrival.
          </p>
        </section>

        <div className="pt-4 border-t border-pink-100 flex flex-wrap gap-3">
          <a
            href="/tracking"
            onClick={(e) => {
              e.preventDefault();
              navigate('tracking');
            }}
            className="min-h-[44px] px-5 rounded-xl bg-[#EC4899] text-white text-sm font-semibold hover:bg-[#D4AF37] hover:text-[#0A0A0A] transition-colors inline-flex items-center gap-2"
          >
            <ShieldCheck className="w-4 h-4" />
            <span>Track Existing Order</span>
          </a>
          <a
            href="/contact"
            onClick={(e) => {
              e.preventDefault();
              navigate('contact');
            }}
            className="min-h-[44px] px-5 rounded-xl bg-[#FFF1F2] text-[#0A0A0A] border border-pink-200 text-sm font-semibold hover:border-[#D4AF37] transition-colors inline-flex items-center gap-2"
          >
            <Sparkles className="w-4 h-4 text-[#EC4899]" />
            <span>Ask Logistics Question</span>
          </a>
        </div>
      </div>
    </div>
  );
};
