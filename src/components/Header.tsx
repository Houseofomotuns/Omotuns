import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Heart,
  Home,
  Info,
  Mail,
  Menu,
  Phone,
  Search,
  ShieldCheck,
  ShoppingBag,
  Store,
  Truck,
  User,
  X,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { AppInstallTopBar, PWAInstallButton } from '../hooks/usePWAInstall';
import { AppRoute, getProductCategories, Product } from '../types';
import { formatNaira } from '../utils/format';
import { getReliableProductImage } from '../utils/productCopy';

export const Header: React.FC = () => {
  const {
    route,
    navigate,
    products,
    searchQuery,
    setSearchQuery,
    setSelectedCategory,
    cartCount,
    wishlistIds,
    user,
    isAdmin,
    settings,
  } = useStore();
  const [bannerDismissed, setBannerDismissed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchFocused, setSearchFocused] = useState(false);
  const desktopSearchRef = useRef<HTMLDivElement>(null);
  const mobileSearchRef = useRef<HTMLDivElement>(null);

  const searchResults = useMemo<Product[]>(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    const visible = products.filter((p) => p.isVisible);
    const nameStartsWith: Product[] = [];
    const nameIncludes: Product[] = [];
    const categoryMatches: Product[] = [];

    for (const p of visible) {
      const nameLower = p.name.toLowerCase();
      if (nameLower.startsWith(q)) nameStartsWith.push(p);
      else if (nameLower.includes(q)) nameIncludes.push(p);
      else if (getProductCategories(p).some((c) => c.toLowerCase().includes(q))) {
        categoryMatches.push(p);
      }
    }
    return [...nameStartsWith, ...nameIncludes, ...categoryMatches];
  }, [products, searchQuery]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      const inDesktop = desktopSearchRef.current?.contains(target);
      const inMobile = mobileSearchRef.current?.contains(target);
      if (!inDesktop && !inMobile) {
        setSearchFocused(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleSearchChange = (value: string) => {
    setSearchQuery(value);
    setSearchFocused(true);
    if (value.trim()) {
      setSelectedCategory('All');
    }
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setSearchFocused(false);
    navigate('shop', { category: 'All' });
  };

  const handlePickProduct = (productId: string) => {
    setSearchFocused(false);
    navigate('product', { productId });
  };

  const goToNav = (
    e: React.MouseEvent,
    nextRoute: AppRoute,
    options?: { category?: 'All'; blogSlug?: null }
  ) => {
    e.preventDefault();
    setMobileMenuOpen(false);
    navigate(nextRoute, options);
  };

  const showDropdown = searchFocused && searchQuery.trim().length > 0;

  return (
    <>
      <div className="sticky top-0 z-40">
        {/* Sticky Top App Download Bar (Always Visible Above Header) */}
        <AppInstallTopBar />

        {/* Slim Dismissible Announcement Bar with Call Help Link */}
        {!bannerDismissed && (
          <div className="bg-[#000000] text-white text-[11px] sm:text-xs py-1.5 px-4 flex items-center justify-center relative border-b border-[#D4AF37]/30">
            <p className="text-center font-medium tracking-wide truncate pr-8">
              <span className="text-[#D4AF37] font-semibold">FREE DELIVERY</span> on Orders Above{' '}
              {formatNaira(settings.freeDeliveryThreshold)}{' '}
              <span className="hidden sm:inline text-zinc-500">|</span>{' '}
              <a
                href="tel:+2348083723275"
                className="inline-flex items-center gap-1 text-pink-200 hover:text-[#D4AF37] transition-colors"
              >
                <Phone className="w-3 h-3 text-[#D4AF37]" />
                <span>Need help? Call +234 808 372 3275</span>
              </a>
            </p>
            <button
              type="button"
              onClick={() => setBannerDismissed(true)}
              className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-zinc-400 hover:text-[#D4AF37] cursor-pointer"
              aria-label="Dismiss announcement"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Main Header (Black background with small gold text) */}
        <header className="bg-[#0A0A0A]/95 backdrop-blur-md border-b border-[#D4AF37]/30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-14 md:h-16 flex items-center justify-between gap-3 md:gap-6">
          {/* Zone 1: Mobile Menu Toggle + Text-only Gold Brand Name on Black */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              aria-expanded={mobileMenuOpen}
              className="md:hidden min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-[#D4AF37] hover:bg-white/10 cursor-pointer"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>

            <a
              href="/"
              onClick={(e) => goToNav(e, 'home', { category: 'All' })}
              className="flex items-center whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4AF37] rounded-lg px-1 py-1"
              aria-label="House of Omotuns Home"
            >
              <span className="font-display text-xs sm:text-sm font-semibold uppercase tracking-[0.2em] text-[#D4AF37]">
                HOUSE OF OMOTUNS
              </span>
            </a>
          </div>

          {/* Zone 2: Desktop Navigation + Global Search */}
          <div className="hidden md:flex items-center gap-3 lg:gap-5 flex-1 min-w-0 max-w-3xl">
            <nav aria-label="Main Navigation" className="flex items-center gap-2.5 lg:gap-4 text-xs lg:text-sm font-medium text-zinc-200">
              <a
                href="/"
                onClick={(e) => goToNav(e, 'home', { category: 'All' })}
                className={`whitespace-nowrap shrink-0 hover:text-[#EC4899] transition-colors ${
                  route === 'home' ? 'text-[#D4AF37] font-semibold' : ''
                }`}
              >
                Home
              </a>
              <a
                href="/shop"
                onClick={(e) => goToNav(e, 'shop', { category: 'All' })}
                className={`whitespace-nowrap shrink-0 hover:text-[#EC4899] transition-colors ${
                  route === 'shop' ? 'text-[#D4AF37] font-semibold' : ''
                }`}
              >
                Shop
              </a>
              <a
                href="/about"
                onClick={(e) => goToNav(e, 'about')}
                className={`whitespace-nowrap shrink-0 hover:text-[#EC4899] transition-colors ${
                  route === 'about' ? 'text-[#D4AF37] font-semibold' : ''
                }`}
              >
                About
              </a>
              <a
                href="/blog"
                onClick={(e) => goToNav(e, 'blog', { blogSlug: null })}
                className={`whitespace-nowrap shrink-0 hover:text-[#EC4899] transition-colors ${
                  route === 'blog' ? 'text-[#D4AF37] font-semibold' : ''
                }`}
              >
                Blog
              </a>
              <a
                href="/contact"
                onClick={(e) => goToNav(e, 'contact')}
                className={`whitespace-nowrap shrink-0 hover:text-[#EC4899] transition-colors ${
                  route === 'contact' ? 'text-[#D4AF37] font-semibold' : ''
                }`}
              >
                Contact
              </a>
              <a
                href="/track-order"
                onClick={(e) => goToNav(e, 'track-order')}
                className={`whitespace-nowrap shrink-0 hover:text-[#EC4899] transition-colors ${
                  route === 'track-order' || route === 'tracking'
                    ? 'text-[#D4AF37] font-semibold'
                    : ''
                }`}
              >
                Track Order
              </a>
              {isAdmin && (
                <a
                  href="/admin"
                  onClick={(e) => goToNav(e, 'admin')}
                  className={`inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 px-2.5 py-1 rounded-xl border transition-colors ${
                    route === 'admin'
                      ? 'bg-[#D4AF37] text-[#0A0A0A] border-[#D4AF37] font-semibold'
                      : 'bg-[#D4AF37]/15 text-[#D4AF37] border-[#D4AF37]/50 hover:bg-[#D4AF37] hover:text-[#0A0A0A] font-semibold'
                  }`}
                >
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>Admin</span>
                </a>
              )}
            </nav>

            <div ref={desktopSearchRef} className="relative flex-1 min-w-[130px] max-w-[190px] lg:max-w-xs xl:max-w-sm ml-auto">
              <form onSubmit={handleSearchSubmit} className="relative">
                <Search className="w-4 h-4 text-[#D4AF37]/80 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  role="combobox"
                  aria-expanded={showDropdown}
                  aria-label="Search products across all categories"
                  value={searchQuery}
                  onFocus={() => setSearchFocused(true)}
                  onKeyDown={(e) => {
                    if (e.key === 'Escape') setSearchFocused(false);
                  }}
                  onChange={(e) => handleSearchChange(e.target.value)}
                  placeholder="Search products by name..."
                  className="w-full h-9 pl-10 pr-8 rounded-xl bg-white/10 border border-[#D4AF37]/35 text-sm text-white placeholder:text-zinc-400 focus:outline-none focus:border-[#EC4899] focus:bg-white/15 transition-colors"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setSearchFocused(false);
                    }}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-zinc-400 hover:text-white cursor-pointer"
                    aria-label="Clear search"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </form>

              {showDropdown && (
                <div className="absolute left-0 right-0 top-full mt-2 bg-white rounded-2xl shadow-2xl border border-[#D4AF37]/40 overflow-hidden z-50">
                  {searchResults.length === 0 ? (
                    <div className="p-4 text-center text-xs text-zinc-500">
                      No products matching &ldquo;{searchQuery.trim()}&rdquo; across categories.
                    </div>
                  ) : (
                    <>
                      <div className="max-h-80 overflow-y-auto divide-y divide-pink-50">
                        {searchResults.slice(0, 6).map((p) => (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() => handlePickProduct(p.id)}
                            className="w-full flex items-center gap-3 p-3 text-left hover:bg-[#FFF1F2] transition-colors cursor-pointer"
                          >
                            <img
                              src={getReliableProductImage(p)}
                              alt={p.name}
                              referrerPolicy="no-referrer"
                              className="w-11 h-11 rounded-lg object-cover bg-rose-50 shrink-0 border border-pink-100"
                            />
                            <div className="flex-1 min-w-0">
                              <p className="text-xs font-semibold text-[#0A0A0A] truncate">
                                {p.name}
                              </p>
                              <p className="text-[11px] text-zinc-500 truncate">
                                {getProductCategories(p).join(' · ')}
                              </p>
                            </div>
                            <span className="text-xs font-bold text-[#9A7210] tabular-nums shrink-0">
                              {formatNaira(p.price)}
                            </span>
                          </button>
                        ))}
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setSearchFocused(false);
                          navigate('shop', { category: 'All' });
                        }}
                        className="w-full px-4 py-2.5 bg-[#FFF1F2] border-t border-pink-100 text-xs font-semibold text-[#EC4899] hover:text-[#0A0A0A] flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <span>
                          View all {searchResults.length}{' '}
                          {searchResults.length === 1 ? 'result' : 'results'} across all categories
                        </span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Zone 3: Actions */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <div className="hidden lg:block">
              <PWAInstallButton variant="compact" />
            </div>

            <button
              type="button"
              onClick={() => navigate('track-order')}
              className={`md:hidden relative min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl transition-colors cursor-pointer ${
                route === 'track-order' || route === 'tracking'
                  ? 'bg-[#D4AF37]/20 text-[#D4AF37]'
                  : 'text-white hover:bg-white/10 hover:text-[#D4AF37]'
              }`}
              aria-label="Track Order"
              title="Track Order"
            >
              <Truck className="w-5 h-5" />
            </button>

            <button
              type="button"
              onClick={() => navigate('wishlist')}
              className="relative min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-white hover:bg-white/10 hover:text-[#EC4899] transition-colors cursor-pointer"
              aria-label="Wishlist"
            >
              <Heart className={`w-5 h-5 ${wishlistIds.length > 0 ? 'fill-[#EC4899] text-[#EC4899]' : ''}`} />
              {wishlistIds.length > 0 && (
                <span className="absolute top-1.5 right-1.5 min-w-[16px] h-4 px-1 rounded-full bg-[#D4AF37] text-[#0A0A0A] text-[10px] font-bold tabular-nums flex items-center justify-center">
                  {wishlistIds.length}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => navigate('cart')}
              className="relative min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-white hover:bg-white/10 hover:text-[#EC4899] transition-colors cursor-pointer"
              aria-label="Shopping Bag"
            >
              <ShoppingBag className="w-5 h-5" />
              {cartCount > 0 && (
                <span className="absolute top-1.5 right-1.5 min-w-[16px] h-4 px-1 rounded-full bg-[#EC4899] text-white text-[10px] font-semibold tabular-nums flex items-center justify-center">
                  {cartCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => navigate('account')}
              className="min-h-[40px] px-3.5 flex items-center gap-2 rounded-xl bg-[#EC4899] text-white text-xs sm:text-sm font-semibold hover:bg-[#D4AF37] hover:text-[#0A0A0A] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <User className="w-4 h-4" />
              <span className="hidden sm:inline">{user ? 'Account' : 'Sign In'}</span>
            </button>
          </div>
        </div>

        {/* Always-Visible Mobile Global Search Bar */}
        <div ref={mobileSearchRef} className="md:hidden px-4 pb-2.5 bg-[#0A0A0A] relative">
          <form onSubmit={handleSearchSubmit} className="relative">
            <Search className="w-4 h-4 text-[#D4AF37]/80 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              role="combobox"
              aria-expanded={showDropdown}
              aria-label="Search products across all categories"
              value={searchQuery}
              onFocus={() => setSearchFocused(true)}
              onKeyDown={(e) => {
                if (e.key === 'Escape') setSearchFocused(false);
              }}
              onChange={(e) => handleSearchChange(e.target.value)}
              placeholder="Search products across all categories..."
              className="w-full h-10 pl-10 pr-9 rounded-xl bg-white/10 border border-[#D4AF37]/40 text-sm text-white placeholder:text-zinc-400 focus:outline-none focus:border-[#EC4899]"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setSearchFocused(false);
                }}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-zinc-400 hover:text-white cursor-pointer"
                aria-label="Clear search"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </form>

          {showDropdown && (
            <div className="absolute left-4 right-4 top-full mt-1 bg-white rounded-2xl shadow-2xl border border-[#D4AF37]/40 overflow-hidden z-50">
              {searchResults.length === 0 ? (
                <div className="p-4 text-center text-xs text-zinc-500">
                  No products matching &ldquo;{searchQuery.trim()}&rdquo;.
                </div>
              ) : (
                <>
                  <div className="max-h-72 overflow-y-auto divide-y divide-pink-50">
                    {searchResults.slice(0, 5).map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => handlePickProduct(p.id)}
                        className="w-full flex items-center gap-3 p-3 text-left hover:bg-[#FFF1F2] transition-colors cursor-pointer"
                      >
                        <img
                          src={getReliableProductImage(p)}
                          alt={p.name}
                          referrerPolicy="no-referrer"
                          className="w-11 h-11 rounded-lg object-cover bg-rose-50 shrink-0 border border-pink-100"
                        />
                        <div className="flex-1 min-w-0">
                          <p className="text-xs font-semibold text-[#0A0A0A] truncate">{p.name}</p>
                          <p className="text-[11px] text-zinc-500 truncate">
                            {getProductCategories(p).join(' · ')}
                          </p>
                        </div>
                        <span className="text-xs font-bold text-[#9A7210] tabular-nums shrink-0">
                          {formatNaira(p.price)}
                        </span>
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setSearchFocused(false);
                      navigate('shop', { category: 'All' });
                    }}
                    className="w-full px-4 py-2.5 bg-[#FFF1F2] border-t border-pink-100 text-xs font-semibold text-[#EC4899] flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <span>
                      View all {searchResults.length}{' '}
                      {searchResults.length === 1 ? 'result' : 'results'}
                    </span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </>
              )}
            </div>
          )}
        </div>

        {/* Mobile Super Admin Quick Menu Bar (only visible to Super Admin) */}
        {isAdmin && (
          <div className="md:hidden bg-[#0A0A0A] border-t border-[#D4AF37]/25 px-4 py-2 flex items-center justify-between gap-2">
            <span className="text-[11px] font-medium text-[#D4AF37] truncate">
              Super Admin Mode
            </span>
            <button
              type="button"
              onClick={() => navigate('admin')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer shrink-0 ${
                route === 'admin'
                  ? 'bg-[#D4AF37] text-[#0A0A0A]'
                  : 'bg-[#D4AF37]/15 text-[#D4AF37] border border-[#D4AF37]/50'
              }`}
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Admin Dashboard</span>
            </button>
          </div>
        )}
        {/* Mobile Slide-Down Navigation Drawer (Clear Links for Mobile Visitors) */}
        {mobileMenuOpen && (
          <div className="md:hidden bg-[#0A0A0A] border-t border-[#D4AF37]/30 px-4 py-4 space-y-3 text-sm">
            <div className="grid grid-cols-2 gap-2">
              <a
                href="/"
                onClick={(e) => goToNav(e, 'home', { category: 'All' })}
                className={`px-3 py-2.5 rounded-xl border inline-flex items-center gap-2 font-medium ${
                  route === 'home'
                    ? 'border-[#D4AF37] bg-[#D4AF37]/15 text-[#D4AF37]'
                    : 'border-zinc-800 text-zinc-200'
                }`}
              >
                <Home className="w-4 h-4 text-[#EC4899]" />
                <span>Home</span>
              </a>
              <a
                href="/shop"
                onClick={(e) => goToNav(e, 'shop', { category: 'All' })}
                className={`px-3 py-2.5 rounded-xl border inline-flex items-center gap-2 font-medium ${
                  route === 'shop'
                    ? 'border-[#D4AF37] bg-[#D4AF37]/15 text-[#D4AF37]'
                    : 'border-zinc-800 text-zinc-200'
                }`}
              >
                <Store className="w-4 h-4 text-[#EC4899]" />
                <span>Shop</span>
              </a>
              <a
                href="/about"
                onClick={(e) => goToNav(e, 'about')}
                className={`px-3 py-2.5 rounded-xl border inline-flex items-center gap-2 font-medium ${
                  route === 'about'
                    ? 'border-[#D4AF37] bg-[#D4AF37]/15 text-[#D4AF37]'
                    : 'border-zinc-800 text-zinc-200'
                }`}
              >
                <Info className="w-4 h-4 text-[#D4AF37]" />
                <span>About Us</span>
              </a>
              <a
                href="/blog"
                onClick={(e) => goToNav(e, 'blog', { blogSlug: null })}
                className={`px-3 py-2.5 rounded-xl border inline-flex items-center gap-2 font-medium ${
                  route === 'blog'
                    ? 'border-[#D4AF37] bg-[#D4AF37]/15 text-[#D4AF37]'
                    : 'border-zinc-800 text-zinc-200'
                }`}
              >
                <BookOpen className="w-4 h-4 text-[#EC4899]" />
                <span>Blog</span>
              </a>
              <a
                href="/contact"
                onClick={(e) => goToNav(e, 'contact')}
                className={`px-3 py-2.5 rounded-xl border inline-flex items-center gap-2 font-medium ${
                  route === 'contact'
                    ? 'border-[#D4AF37] bg-[#D4AF37]/15 text-[#D4AF37]'
                    : 'border-zinc-800 text-zinc-200'
                }`}
              >
                <Mail className="w-4 h-4 text-[#D4AF37]" />
                <span>Contact</span>
              </a>
              <a
                href="/track-order"
                onClick={(e) => goToNav(e, 'track-order')}
                className={`px-3 py-2.5 rounded-xl border inline-flex items-center gap-2 font-medium ${
                  route === 'track-order' || route === 'tracking'
                    ? 'border-[#D4AF37] bg-[#D4AF37]/15 text-[#D4AF37]'
                    : 'border-zinc-800 text-zinc-200'
                }`}
              >
                <Truck className="w-4 h-4 text-[#EC4899]" />
                <span>Track Order</span>
              </a>
            </div>
            <div className="pt-2 border-t border-zinc-800 flex flex-wrap gap-x-4 gap-y-2 text-xs text-zinc-400">
              <a href="/shipping-and-returns" onClick={(e) => goToNav(e, 'shipping-and-returns')} className="hover:text-[#EC4899]">
                Shipping &amp; Returns
              </a>
              <a href="/privacy-policy" onClick={(e) => goToNav(e, 'privacy-policy')} className="hover:text-[#EC4899]">
                Privacy Policy
              </a>
              <a href="/terms" onClick={(e) => goToNav(e, 'terms')} className="hover:text-[#EC4899]">
                Terms
              </a>
              <a href="/cookie-policy" onClick={(e) => goToNav(e, 'cookie-policy')} className="hover:text-[#EC4899]">
                Cookies
              </a>
            </div>
          </div>
        )}
      </header>
      </div>

      {/* Mobile Fixed Bottom Thumb-Zone Navigation */}
      <nav
        aria-label="Mobile Navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-[#D4AF37]/30 pb-safe"
      >
        <div className={`grid ${isAdmin ? 'grid-cols-5' : 'grid-cols-4'} h-14 items-center`}>
          <button
            type="button"
            onClick={() => navigate('home', { category: 'All' })}
            className={`flex flex-col items-center justify-center h-full cursor-pointer ${
              route === 'home' ? 'text-[#EC4899]' : 'text-zinc-600'
            }`}
          >
            <Home className="w-5 h-5" />
            <span className="text-[10px] font-medium mt-0.5">Home</span>
          </button>

          <button
            type="button"
            onClick={() => navigate('shop')}
            className={`flex flex-col items-center justify-center h-full cursor-pointer ${
              route === 'shop' ? 'text-[#EC4899]' : 'text-zinc-600'
            }`}
          >
            <Store className="w-5 h-5" />
            <span className="text-[10px] font-medium mt-0.5">Shop</span>
          </button>

          <button
            type="button"
            onClick={() => navigate('cart')}
            className={`relative flex flex-col items-center justify-center h-full cursor-pointer ${
              route === 'cart' || route === 'checkout' ? 'text-[#EC4899]' : 'text-zinc-600'
            }`}
          >
            <ShoppingBag className="w-5 h-5" />
            {cartCount > 0 && (
              <span className="absolute top-1.5 right-1/4 min-w-[16px] h-4 px-1 rounded-full bg-[#EC4899] text-white text-[10px] font-bold tabular-nums flex items-center justify-center">
                {cartCount}
              </span>
            )}
            <span className="text-[10px] font-medium mt-0.5">Bag</span>
          </button>

          <button
            type="button"
            onClick={() => navigate('account')}
            className={`flex flex-col items-center justify-center h-full cursor-pointer ${
              route === 'account' ? 'text-[#EC4899]' : 'text-zinc-600'
            }`}
          >
            <User className="w-5 h-5" />
            <span className="text-[10px] font-medium mt-0.5">Account</span>
          </button>

          {isAdmin && (
            <button
              type="button"
              onClick={() => navigate('admin')}
              className={`flex flex-col items-center justify-center h-full cursor-pointer ${
                route === 'admin' ? 'text-[#C9A227]' : 'text-zinc-600'
              }`}
            >
              <ShieldCheck className="w-5 h-5 text-[#D4AF37]" />
              <span className="text-[10px] font-medium mt-0.5">Admin</span>
            </button>
          )}
        </div>
      </nav>
    </>
  );
};
