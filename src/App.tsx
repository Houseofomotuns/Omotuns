import React from 'react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { StoreProvider, useStore } from './context/StoreContext';
import { SplashScreen } from './components/SplashScreen';
import { Header } from './components/Header';
import { HomeView } from './components/HomeView';
import { ProductDetailView } from './components/ProductDetailView';
import { CartCheckoutView } from './components/CartCheckoutView';
import { AccountView } from './components/AccountView';
import { AdminDashboardView } from './components/AdminDashboardView';
import { AdminMigrateView } from './components/AdminMigrateView';
import { WelcomeModal } from './components/WelcomeModal';
import { OmotunsAssistant } from './components/OmotunsAssistant';
import { Footer } from './components/Footer';
import { AdSlot } from './components/AdSlot';
import { BlogView } from './components/BlogView';
import {
  AboutPage,
  ContactPage,
  CookiePolicyPage,
  PrivacyPolicyPage,
  ShippingReturnsPage,
  TermsPage,
} from './components/InfoPagesView';
import { AppInstallPopup, OfflineIndicator } from './hooks/usePWAInstall';

const ToastStack: React.FC = () => {
  const { toasts } = useStore();
  if (toasts.length === 0) return null;

  return (
    <div className="fixed top-28 right-4 z-[75] flex flex-col gap-2 max-w-xs w-full pointer-events-none">
      {toasts.map((toast) => (
        <div
          key={toast.id}
          className={`rounded-xl px-4 py-3 text-xs font-semibold shadow-lg border backdrop-blur-md transition-all ${
            toast.tone === 'error'
              ? 'bg-rose-600 text-white border-rose-500'
              : toast.tone === 'info'
              ? 'bg-[#0A0A0A] text-[#D4AF37] border-[#D4AF37]/50'
              : 'bg-[#EC4899] text-white border-[#D4AF37]/40'
          }`}
        >
          {toast.text}
        </div>
      ))}
    </div>
  );
};

const StorefrontShell: React.FC = () => {
  const { route } = useStore();

  return (
    <div className="min-h-screen flex flex-col bg-white text-[#0A0A0A]">
      <SplashScreen />
      <AppInstallPopup />
      <WelcomeModal />
      <Header />
      <AdSlot slotId="below-header" />
      <ToastStack />
      <main className="flex-1">
        {route === 'home' && <HomeView mode="home" />}
        {route === 'shop' && <HomeView mode="shop" />}
        {route === 'product' && <ProductDetailView />}
        {route === 'cart' && <CartCheckoutView mode="cart" />}
        {route === 'checkout' && <CartCheckoutView mode="checkout" />}
        {route === 'order-success' && <CartCheckoutView mode="order-success" />}
        {route === 'account' && <AccountView initialTab="orders" />}
        {route === 'tracking' && <AccountView initialTab="tracking" />}
        {route === 'wishlist' && <AccountView initialTab="wishlist" />}
        {route === 'admin' && <AdminDashboardView />}
        {route === 'admin-migrate' && <AdminMigrateView />}
        {route === 'about' && <AboutPage />}
        {route === 'contact' && <ContactPage />}
        {route === 'privacy-policy' && <PrivacyPolicyPage />}
        {route === 'terms' && <TermsPage />}
        {route === 'shipping-and-returns' && <ShippingReturnsPage />}
        {route === 'cookie-policy' && <CookiePolicyPage />}
        {route === 'blog' && <BlogView />}
      </main>
      <Footer />
      <OmotunsAssistant />
      <OfflineIndicator />
    </div>
  );
};

export function App() {
  return (
    <ErrorBoundary>
      <StoreProvider>
        <StorefrontShell />
      </StoreProvider>
    </ErrorBoundary>
  );
}

export default App;
