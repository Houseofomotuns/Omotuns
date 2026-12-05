import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Volume2, X } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { BRAND_LOGO_URL, CategoryName } from '../types';

const WELCOME_SESSION_KEY = 'hoo_welcome_popup_shown_v1';

const WELCOME_VOICE_TEXT =
  'Welcome to House of Omotuns! Your home of beautiful, classy and affordable fashion. Shop quality wears, pay easily by bank transfer, and we deliver to you anywhere. Thank you for shopping with us!';

interface ShowcaseCategoryItem {
  label: string;
  image: string;
  category: CategoryName;
  searchHint?: string;
}

const WHAT_WE_SELL_ITEMS: ShowcaseCategoryItem[] = [
  {
    label: 'Dresses',
    image: '/src/assets/images/prod_silk_wrap_dress_1795724915458.jpg',
    category: 'Fashion & Accessories',
    searchHint: 'Dress',
  },
  {
    label: 'Bags',
    image: '/src/assets/images/prod_structured_handbag_1795724917148.jpg',
    category: 'Fashion & Accessories',
    searchHint: 'Bag',
  },
  {
    label: 'Shoes',
    image: '/src/assets/images/prod_strappy_heels_1795724917957.jpg',
    category: 'Fashion & Accessories',
    searchHint: 'Heels',
  },
  {
    label: 'Wristwatches',
    image: '/src/assets/images/prod_rosegold_watch_1795724918712.jpg',
    category: 'Fashion & Accessories',
    searchHint: 'Watch',
  },
  {
    label: 'Accessories',
    image: '/src/assets/images/prod_cateye_sunglasses_1795724915981.jpg',
    category: 'Fashion & Accessories',
    searchHint: '',
  },
  {
    label: 'Kids & Fashion',
    image: '/src/assets/images/prod_kiddies_outfit_1795724947997.jpg',
    category: 'Baby & Kiddies',
    searchHint: '',
  },
];

// Module-level reference prevents browser GC from cutting off speech after modal unmounts
let activeWelcomeUtterance: SpeechSynthesisUtterance | null = null;

function selectFriendlyFemaleVoice(voices: SpeechSynthesisVoice[]): SpeechSynthesisVoice | null {
  if (!voices.length) return null;
  const femaleHints =
    /female|samantha|victoria|karen|moira|tessa|fiona|kate|serena|aria|jenny|zira|susan|hazel|libby|sonia|natasha|google uk english female|google us english/i;
  const maleExclude = /male\b|daniel|alex|david|mark|rishi|aaron|fred|oliver|arthur|george|ryan|thomas/i;

  const englishVoices = voices.filter((v) => v.lang.toLowerCase().startsWith('en'));
  const pool = englishVoices.length > 0 ? englishVoices : voices;

  return (
    pool.find((v) => femaleHints.test(v.name) && !maleExclude.test(v.name)) ||
    pool.find((v) => !maleExclude.test(v.name)) ||
    pool[0] ||
    null
  );
}

function playWelcomeVoiceNote(): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    const synth = window.speechSynthesis;
    synth.cancel();

    const utterance = new SpeechSynthesisUtterance(WELCOME_VOICE_TEXT);
    const voices = synth.getVoices();
    const chosenVoice = selectFriendlyFemaleVoice(voices);
    if (chosenVoice) {
      utterance.voice = chosenVoice;
      utterance.lang = chosenVoice.lang;
    } else {
      utterance.lang = 'en-NG';
    }
    utterance.rate = 0.96;
    utterance.pitch = 1.08;
    utterance.volume = 1;

    activeWelcomeUtterance = utterance;
    utterance.onend = () => {
      if (activeWelcomeUtterance === utterance) {
        activeWelcomeUtterance = null;
      }
    };
    utterance.onerror = () => {
      if (activeWelcomeUtterance === utterance) {
        activeWelcomeUtterance = null;
      }
    };

    synth.speak(utterance);
  } catch {
    // Ignore speech synthesis errors on unsupported environments
  }
}

export const WelcomeModal: React.FC = () => {
  const {
    route,
    banner,
    settings,
    showWelcomeModal,
    dismissWelcomeModal,
    navigate,
    setSearchQuery,
  } = useStore();

  const [firstVisitOpen, setFirstVisitOpen] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const closingRef = useRef(false);
  const closeTimerRef = useRef<number | null>(null);

  // Warm up browser voice list so female voice selection is ready immediately on first click
  useEffect(() => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    const synth = window.speechSynthesis;
    synth.getVoices();
    const handleVoicesChanged = () => {
      synth.getVoices();
    };
    synth.addEventListener?.('voiceschanged', handleVoicesChanged);
    return () => {
      synth.removeEventListener?.('voiceschanged', handleVoicesChanged);
    };
  }, []);

  // Open on first visit to Homepage after 1 second, once per browser session
  useEffect(() => {
    if (route !== 'home') return;
    try {
      if (sessionStorage.getItem(WELCOME_SESSION_KEY) === '1') return;
    } catch {
      // ignore sessionStorage access errors
    }

    const timerId = window.setTimeout(() => {
      try {
        if (sessionStorage.getItem(WELCOME_SESSION_KEY) === '1') return;
        sessionStorage.setItem(WELCOME_SESSION_KEY, '1');
      } catch {
        // ignore
      }
      closingRef.current = false;
      setFirstVisitOpen(true);
    }, 1000);

    return () => {
      window.clearTimeout(timerId);
    };
  }, [route]);

  useEffect(() => {
    return () => {
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
      }
    };
  }, []);

  const isVisible = firstVisitOpen || showWelcomeModal;

  const markSessionDismissed = useCallback(() => {
    try {
      sessionStorage.setItem(WELCOME_SESSION_KEY, '1');
    } catch {
      // ignore
    }
  }, []);

  // Secret speaker inside X button: plays welcome voice immediately, then closes after 0.5s
  const handleSecretClose = useCallback(() => {
    if (closingRef.current) return;
    closingRef.current = true;
    markSessionDismissed();
    playWelcomeVoiceNote();
    setIsSpeaking(true);

    closeTimerRef.current = window.setTimeout(() => {
      setFirstVisitOpen(false);
      dismissWelcomeModal();
      setIsSpeaking(false);
      closingRef.current = false;
    }, 500);
  }, [dismissWelcomeModal, markSessionDismissed]);

  const handlePlayVoiceButton = useCallback((e: React.MouseEvent) => {
    e.stopPropagation();
    playWelcomeVoiceNote();
    setIsSpeaking(true);
    window.setTimeout(() => setIsSpeaking(false), 1800);
  }, []);

  const handlePickSellItem = (item: ShowcaseCategoryItem) => {
    markSessionDismissed();
    setFirstVisitOpen(false);
    dismissWelcomeModal();
    setSearchQuery(item.searchHint || '');
    navigate('shop', { category: item.category });
  };

  if (!isVisible) return null;

  const mainFashionImage =
    banner.image || '/src/assets/images/hero_fashion_editorial_1795724914577.jpg';

  return (
    <div
      className="fixed inset-0 z-[72] flex items-center justify-center bg-black/75 backdrop-blur-sm p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Welcome to House of Omotuns"
      onClick={handleSecretClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-md max-h-[92dvh] overflow-y-auto overscroll-contain rounded-3xl bg-white shadow-2xl border-2 border-[#D4AF37]/75 text-center"
      >
        {/* Top-Right Close X Button (Secret hidden speaker inside — no speaker icon shown) */}
        <button
          type="button"
          onClick={handleSecretClose}
          aria-label="Close welcome popup"
          className="absolute top-3 right-3 z-30 w-9 h-9 rounded-full bg-white/95 hover:bg-[#FFF1F2] text-[#0A0A0A] border border-pink-200 shadow-md flex items-center justify-center cursor-pointer transition-transform active:scale-95"
        >
          <X className="w-4 h-4 stroke-[2.5]" />
        </button>

        {/* Top Section: Centered Brand Logo + Tagline */}
        <div className="pt-5 pb-3.5 px-4 bg-gradient-to-b from-[#FFF1F2] to-white">
          <img
            src={BRAND_LOGO_URL}
            alt="House of Omotuns Logo"
            referrerPolicy="no-referrer"
            onError={(e) => {
              e.currentTarget.src = '/src/assets/images/logo_light_pink_1795728688180.jpg';
            }}
            className="w-16 h-16 sm:w-20 sm:h-20 rounded-full object-contain bg-[#0A0A0A] ring-2 ring-[#D4AF37] mx-auto shadow-md"
          />
          <p className="mt-2.5 text-[10px] sm:text-[11px] font-bold tracking-[0.2em] uppercase text-[#9A7210]">
            CLASSY • BEAUTIFUL • AFFORDABLE
          </p>
        </div>

        {/* Main Store / Boutique Fashion Image (Full Width) */}
        <div className="w-full h-44 sm:h-52 bg-[#FFF1F2] overflow-hidden border-y border-[#D4AF37]/30">
          <img
            src={mainFashionImage}
            alt="House of Omotuns Classy Fashion Collection"
            referrerPolicy="no-referrer"
            onError={(e) => {
              e.currentTarget.src = '/src/assets/images/prod_pink_blazer_set_1795724914660.jpg';
            }}
            className="w-full h-full object-cover object-center"
          />
        </div>

        {/* Big Bold Headline */}
        <div className="px-4 pt-4 pb-3">
          <p className="text-xs sm:text-sm font-extrabold tracking-widest uppercase text-[#0A0A0A]">
            WELCOME TO
          </p>
          <h2 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-[#EC4899] mt-0.5 leading-tight">
            HOUSE OF OMOTUNS
          </h2>
          <div className="w-16 h-1 rounded-full bg-[#D4AF37] mx-auto mt-1.5" />
          <p className="mt-2 text-xs sm:text-sm font-medium text-[#0A0A0A]">
            Shop classy fashion in Ojokoro, Lagos State.
          </p>
        </div>

        {/* WHAT WE SELL Section (6 scrollable thumbnails) */}
        <div className="px-3 sm:px-4 pb-4">
          <h3 className="text-xs sm:text-sm font-extrabold uppercase tracking-widest text-[#EC4899] text-center mb-2.5">
            WHAT WE SELL
          </h3>
          <div className="flex items-start gap-2.5 overflow-x-auto pb-1.5 px-1 snap-x sm:grid sm:grid-cols-6 sm:gap-2">
            {WHAT_WE_SELL_ITEMS.map((item) => (
              <button
                key={item.label}
                type="button"
                onClick={() => handlePickSellItem(item)}
                className="min-w-[66px] sm:min-w-0 snap-start flex flex-col items-center gap-1.5 group cursor-pointer focus-visible:outline-none"
              >
                <div className="w-14 h-14 rounded-2xl overflow-hidden border border-[#D4AF37]/50 bg-[#FFF1F2] shadow-sm group-hover:border-[#EC4899] transition-colors shrink-0">
                  <img
                    src={item.image}
                    alt={item.label}
                    referrerPolicy="no-referrer"
                    onError={(e) => {
                      e.currentTarget.src = BRAND_LOGO_URL;
                    }}
                    className="w-full h-full object-cover"
                  />
                </div>
                <span className="text-[10px] sm:text-[11px] font-semibold text-[#0A0A0A] leading-tight text-center group-hover:text-[#EC4899]">
                  {item.label}
                </span>
              </button>
            ))}
          </div>
        </div>

        {/* Bottom Dark Section — Address Bar */}
        <div className="bg-[#0A0A0A] text-white px-4 py-3.5 text-left text-[11px] sm:text-xs space-y-1.5 border-t-2 border-[#D4AF37]">
          <p className="font-semibold leading-snug text-white break-words">
            📍 {settings.pickupAddress}
          </p>
          <p className="text-zinc-200 tabular-nums">
            📞{' '}
            <a
              href="https://wa.me/2348026664757"
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-[#D4AF37] transition-colors"
            >
              0802 666 4757
            </a>{' '}
            •{' '}
            <a
              href="tel:+2348083723275"
              className="hover:text-[#D4AF37] transition-colors"
            >
              0808 372 3275
            </a>
          </p>
          <p className="text-zinc-200">
            🌐 houseofomotuns - Instagram:{' '}
            <a
              href="https://instagram.com/houseofomotunss"
              target="_blank"
              rel="noopener noreferrer"
              className="text-[#D4AF37] font-semibold hover:underline"
            >
              @houseofomotunss
            </a>
          </p>
        </div>

        {/* Bottom Action Buttons + Visible Bottom-Right Audio Button */}
        <div className="bg-white px-4 py-3.5 border-t border-pink-100 space-y-2.5">
          <div className="grid grid-cols-2 gap-2.5">
            <a
              href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                settings.pickupAddress
              )}`}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[44px] px-3 rounded-xl bg-[#EC4899] text-white text-xs sm:text-sm font-bold hover:bg-[#D4AF37] hover:text-[#0A0A0A] transition-colors inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
            >
              <span aria-hidden="true">📍</span>
              <span>Directions</span>
            </a>
            <a
              href="tel:+2348083723275"
              className="min-h-[44px] px-3 rounded-xl bg-white text-[#0A0A0A] border border-zinc-300 text-xs sm:text-sm font-bold hover:border-[#EC4899] hover:bg-[#FFF1F2] transition-colors inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
            >
              <span aria-hidden="true">📞</span>
              <span>Call Us</span>
            </a>
          </div>

          <div className="flex justify-end">
            <button
              type="button"
              onClick={handlePlayVoiceButton}
              aria-label="Play House of Omotuns welcome voice message"
              title="Play welcome voice message"
              className={`min-h-[36px] px-3 py-1 rounded-full border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                isSpeaking
                  ? 'bg-[#D4AF37] text-[#0A0A0A] border-[#D4AF37]'
                  : 'bg-[#FFF1F2] text-[#0A0A0A] border-[#D4AF37]/50 hover:bg-[#D4AF37]/25'
              }`}
            >
              <span aria-hidden="true">🔊</span>
              <Volume2 className="w-3.5 h-3.5 text-[#EC4899]" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
