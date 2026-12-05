import React, { useEffect, useState } from 'react';
import { Download, Smartphone, WifiOff, X } from 'lucide-react';
import { BRAND_LOGO_URL } from '../types';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

// Shared singleton state so Top Bar, Install Popup, Header, and Footer all share one beforeinstallprompt event
let sharedDeferredPrompt: BeforeInstallPromptEvent | null = null;
let sharedIsInstalled = false;
let listenersInitialized = false;
const subscribers = new Set<() => void>();

function notifySubscribers() {
  subscribers.forEach((cb) => cb());
}

function initPWAListeners() {
  if (listenersInitialized || typeof window === 'undefined') return;
  listenersInitialized = true;

  sharedIsInstalled =
    window.matchMedia('(display-mode: standalone)').matches ||
    (window.navigator as unknown as { standalone?: boolean }).standalone === true;

  window.addEventListener('beforeinstallprompt', (e: Event) => {
    e.preventDefault();
    sharedDeferredPrompt = e as BeforeInstallPromptEvent;
    notifySubscribers();
  });

  window.addEventListener('appinstalled', () => {
    sharedIsInstalled = true;
    sharedDeferredPrompt = null;
    notifySubscribers();
  });
}

export function usePWAInstall() {
  const [, setTick] = useState(0);
  const [isIOS, setIsIOS] = useState(false);

  useEffect(() => {
    initPWAListeners();
    const userAgent = window.navigator.userAgent.toLowerCase();
    setIsIOS(/iphone|ipad|ipod/.test(userAgent));

    const cb = () => setTick((t) => t + 1);
    subscribers.add(cb);
    return () => {
      subscribers.delete(cb);
    };
  }, []);

  const install = async (): Promise<boolean> => {
    if (!sharedDeferredPrompt) return false;
    await sharedDeferredPrompt.prompt();
    const { outcome } = await sharedDeferredPrompt.userChoice;
    if (outcome === 'accepted') {
      sharedIsInstalled = true;
      sharedDeferredPrompt = null;
      notifySubscribers();
      return true;
    }
    return false;
  };

  return {
    isInstallable: !!sharedDeferredPrompt,
    isInstalled: sharedIsInstalled,
    isIOS,
    install,
  };
}

export function useOnlineStatus() {
  const [isOnline, setIsOnline] = useState(typeof navigator !== 'undefined' ? navigator.onLine : true);

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  return isOnline;
}

const InstallGuideModal: React.FC<{ isIOS: boolean; onClose: () => void }> = ({ isIOS, onClose }) => (
  <div
    className="fixed inset-0 z-[70] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
    role="dialog"
    aria-modal="true"
    aria-label="Install Houseofomotuns App"
  >
    <div className="w-full max-w-sm rounded-3xl bg-white p-6 shadow-2xl border border-pink-100">
      <div className="flex items-start justify-between gap-4">
        <div className="flex items-center gap-3">
          <img
            src={BRAND_LOGO_URL}
            alt="House of Omotuns"
            referrerPolicy="no-referrer"
            className="w-11 h-11 rounded-full object-contain bg-[#0A0A0A] ring-2 ring-[#D4AF37]"
          />
          <div>
            <h3 className="text-base font-semibold text-[#0A0A0A]">Install Houseofomotuns App</h3>
            <p className="text-xs text-zinc-500">Add to your phone home screen</p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-zinc-400 hover:text-zinc-700 hover:bg-zinc-100 cursor-pointer"
          aria-label="Close install guide"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
      <div className="mt-4 space-y-2.5 text-sm text-zinc-600">
        {isIOS ? (
          <>
            <p>1. Tap the <strong>Share</strong> icon in the Safari toolbar.</p>
            <p>2. Scroll down and tap <strong>Add to Home Screen</strong>.</p>
            <p>3. Tap <strong>Add</strong> to launch Houseofomotuns like a native app.</p>
          </>
        ) : (
          <>
            <p>1. Open your browser menu (three dots in Chrome / Edge).</p>
            <p>2. Tap <strong>Install app</strong> or <strong>Add to Home screen</strong>.</p>
            <p className="text-xs text-zinc-400">
              On Android Chrome over HTTPS, tapping Install triggers the native install prompt automatically.
            </p>
          </>
        )}
      </div>
      <button
        type="button"
        onClick={onClose}
        className="mt-5 w-full rounded-xl bg-[#EC4899] py-2.5 text-sm font-semibold text-white hover:bg-[#D4AF37] hover:text-[#0A0A0A] transition-colors cursor-pointer"
      >
        Got it
      </button>
    </div>
  </div>
);

/**
 * Sticky top bar rendered at the very top of the site (above header).
 * Always visible with "📱 Download Houseofomotuns App - Shop Faster!" + [Install] button.
 */
export const AppInstallTopBar: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  const handleInstallClick = async () => {
    if (isInstallable) {
      await install();
    } else if (!isInstalled) {
      setShowGuide(true);
    }
  };

  return (
    <>
      <div className="bg-gradient-to-r from-[#EC4899] via-[#db2777] to-[#EC4899] text-white px-3 py-1.5 border-b border-[#D4AF37]/40">
        <div className="max-w-7xl mx-auto flex items-center justify-center gap-2.5 sm:gap-3 text-xs font-semibold">
          <span className="truncate">📱 Download Houseofomotuns App - Shop Faster!</span>
          <button
            type="button"
            onClick={handleInstallClick}
            className="px-3 py-1 rounded-lg bg-[#0A0A0A] text-[#D4AF37] border border-[#D4AF37]/60 text-[11px] font-bold hover:bg-[#D4AF37] hover:text-[#0A0A0A] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {isInstalled ? 'Installed' : 'Install'}
          </button>
        </div>
      </div>

      {showGuide && <InstallGuideModal isIOS={isIOS} onClose={() => setShowGuide(false)} />}
    </>
  );
};

/**
 * Immediate App Download Popup shown when the app opens.
 */
export const AppInstallPopup: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [open, setOpen] = useState(true);
  const [showGuide, setShowGuide] = useState(false);

  if (!open || isInstalled) return null;

  const handleInstall = async () => {
    if (isInstallable) {
      const accepted = await install();
      if (accepted) {
        setOpen(false);
        return;
      }
    }
    setOpen(false);
    setShowGuide(true);
  };

  return (
    <>
      <div
        className="fixed inset-0 z-[55] flex items-center justify-center bg-black/55 backdrop-blur-sm p-4"
        role="dialog"
        aria-modal="true"
        aria-label="Download Houseofomotuns App"
      >
        <div className="w-full max-w-md rounded-3xl bg-white p-6 sm:p-7 shadow-2xl border-2 border-[#D4AF37]/50 text-center relative">
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="absolute top-3.5 right-3.5 w-8 h-8 rounded-full text-zinc-400 hover:text-zinc-700 hover:bg-zinc-100 flex items-center justify-center cursor-pointer"
            aria-label="Close popup"
          >
            <X className="w-4 h-4" />
          </button>

          <img
            src={BRAND_LOGO_URL}
            alt="House of Omotuns App"
            referrerPolicy="no-referrer"
            className="w-20 h-20 rounded-full object-contain bg-[#0A0A0A] ring-2 ring-[#D4AF37] mx-auto shadow-md"
          />

          <h2 className="mt-4 font-display text-2xl font-semibold text-[#0A0A0A]">
            Download Houseofomotuns App
          </h2>
          <p className="mt-2 text-sm text-zinc-600 leading-relaxed">
            Install our app for faster shopping, exclusive deals &amp; flash sale alerts!
          </p>

          <div className="mt-6 flex flex-col sm:flex-row gap-2.5">
            <button
              type="button"
              onClick={handleInstall}
              className="flex-1 min-h-[46px] px-5 rounded-xl bg-[#EC4899] text-white text-sm font-semibold hover:bg-[#D4AF37] hover:text-[#0A0A0A] transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <Download className="w-4 h-4" />
              <span>Install App</span>
            </button>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="flex-1 min-h-[46px] px-5 rounded-xl border border-pink-200 text-zinc-700 text-sm font-semibold hover:bg-[#FFF1F2] transition-colors cursor-pointer"
            >
              Maybe Later
            </button>
          </div>
        </div>
      </div>

      {showGuide && <InstallGuideModal isIOS={isIOS} onClose={() => setShowGuide(false)} />}
    </>
  );
};

export const PWAInstallButton: React.FC<{ variant?: 'compact' | 'footer' }> = ({ variant = 'compact' }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuideModal, setShowGuideModal] = useState(false);

  if (isInstalled) return null;

  const handleClick = async () => {
    if (isInstallable) {
      await install();
    } else {
      setShowGuideModal(true);
    }
  };

  if (variant === 'compact' && !isInstallable && !isIOS) {
    return null;
  }

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className={
          variant === 'footer'
            ? 'inline-flex items-center gap-2 rounded-xl border border-[#D4AF37]/50 bg-[#0A0A0A] px-4 py-2.5 text-sm font-medium text-[#D4AF37] hover:bg-[#D4AF37] hover:text-[#0A0A0A] transition-colors whitespace-nowrap shrink-0 cursor-pointer'
            : 'inline-flex items-center gap-1.5 rounded-lg bg-pink-500 px-3 py-1.5 text-xs font-semibold text-white hover:bg-pink-600 transition-colors whitespace-nowrap shrink-0 cursor-pointer'
        }
      >
        {isIOS ? <Smartphone className="w-3.5 h-3.5" /> : <Download className="w-3.5 h-3.5" />}
        <span>{variant === 'footer' ? 'Add to Home Screen (App)' : 'Install App'}</span>
      </button>

      {showGuideModal && (
        <InstallGuideModal isIOS={isIOS} onClose={() => setShowGuideModal(false)} />
      )}
    </>
  );
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div className="fixed bottom-20 md:bottom-5 left-4 z-50 flex items-center gap-2 rounded-xl bg-zinc-900 px-3.5 py-2 text-xs font-medium text-white shadow-lg border border-zinc-700">
      <WifiOff className="w-3.5 h-3.5 text-amber-400" />
      <span>Offline Mode — Showing cached catalog</span>
    </div>
  );
};
