import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Award,
  Baby,
  BookOpen,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  CookingPot,
  Fan,
  Flame,
  Headphones,
  LayoutGrid,
  MapPin,
  Quote,
  Search,
  ShieldCheck,
  Shirt,
  SlidersHorizontal,
  Sparkles,
  Star,
  Truck,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { BLOG_ARTICLES } from '../data/blogData';
import { resolveBrandAssetUrl } from '../data/brandAssets';
import {
  BRAND_LOGO_URL,
  CATEGORIES,
  CategoryName,
  getProductCategories,
  HERO_LOGO_URL,
  productHasCategory,
  PromoBanner,
} from '../types';
import { formatNaira } from '../utils/format';
import { AdSlot } from './AdSlot';
import { ContactStrip } from './ContactStrip';
import { LagosClock } from './LagosClock';
import { ProductCard } from './ProductCard';

type CollectionTab = 'All' | 'Trending' | 'Best Sellers' | 'New Arrivals';
type SortOption = 'featured' | 'price-asc' | 'price-desc' | 'newest' | 'rating';

const STORE_TESTIMONIALS = [
  {
    id: 'testi_1',
    name: 'Adebisi O.',
    location: 'Ikeja, Lagos',
    rating: 5,
    quote:
      'Ordered a quilted handbag and two-piece blazer set on Tuesday morning—bank transfer confirmation took less than 15 minutes and my parcel arrived the very next afternoon in neat packaging.',
  },
  {
    id: 'testi_2',
    name: 'Chidinma K.',
    location: 'Wuse II, Abuja',
    rating: 5,
    quote:
      'The digital air fryer and vacuum food flasks arrived safely in Abuja via waybill. Exactly as pictured on the website and customer care kept checking in until I collected them.',
  },
  {
    id: 'testi_3',
    name: 'Toluwanimi A.',
    location: 'Ojokoro, Lagos',
    rating: 5,
    quote:
      'I picked up my wristwatch and perfume gift set directly at No. 10, Oke Street, Ahmadiyah Bus-Stop. Warm service, authentic quality, and zero delivery fee for pickup!',
  },
];

function getTimestampMs(ts: unknown): number {
  if (!ts) return 0;
  if (typeof ts === 'number') return ts;
  if (typeof ts === 'string') {
    const parsed = new Date(ts).getTime();
    return Number.isNaN(parsed) ? 0 : parsed;
  }
  if (ts instanceof Date) return ts.getTime();
  if (
    typeof ts === 'object' &&
    'toMillis' in ts &&
    typeof (ts as { toMillis: () => number }).toMillis === 'function'
  ) {
    return (ts as { toMillis: () => number }).toMillis();
  }
  if (
    typeof ts === 'object' &&
    'seconds' in ts &&
    typeof (ts as { seconds: number }).seconds === 'number'
  ) {
    return (ts as { seconds: number }).seconds * 1000;
  }
  return 0;
}

export const HomeView: React.FC<{ mode: 'home' | 'shop' }> = ({ mode }) => {
  const {
    products,
    categories,
    reviews,
    banner,
    activePromos,
    settings,
    selectedCategory,
    setSelectedCategory,
    searchQuery,
    setSearchQuery,
    navigate,
    isAdmin,
  } = useStore();

  const [collectionTab, setCollectionTab] = useState<CollectionTab>('All');
  const [sortBy, setSortBy] = useState<SortOption>('featured');
  const [openFaqIdx, setOpenFaqIdx] = useState<number | null>(0);
  const [promoSlide, setPromoSlide] = useState(0);
  const [promoPaused, setPromoPaused] = useState(false);
  const [failedPromoImgs, setFailedPromoImgs] = useState<Record<string, boolean>>({});
  const promoTouchStartX = useRef<number | null>(null);
  const [countdown, setCountdown] = useState({ hours: '14', mins: '32', secs: '45' });

  useEffect(() => {
    setPromoSlide((prev) => (activePromos.length === 0 ? 0 : prev % activePromos.length));
  }, [activePromos.length]);

  useEffect(() => {
    setFailedPromoImgs({});
  }, [activePromos]);

  useEffect(() => {
    if (mode !== 'home' || activePromos.length <= 1 || promoPaused) return;
    const timer = window.setInterval(() => {
      setPromoSlide((prev) => (prev + 1) % activePromos.length);
    }, 4000);
    return () => window.clearInterval(timer);
  }, [mode, activePromos.length, promoPaused]);

  // Live Flash Sale Countdown
  useEffect(() => {
    const targetMs = banner.flashSaleEndAt
      ? new Date(banner.flashSaleEndAt).getTime()
      : Date.now() + 14 * 3600 * 1000;

    const tick = () => {
      const diff = Math.max(0, targetMs - Date.now());
      const hrs = Math.floor(diff / (1000 * 60 * 60));
      const mins = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
      const secs = Math.floor((diff % (1000 * 60)) / 1000);
      setCountdown({
        hours: String(hrs).padStart(2, '0'),
        mins: String(mins).padStart(2, '0'),
        secs: String(secs).padStart(2, '0'),
      });
    };
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [banner.flashSaleEndAt]);

  const visibleProducts = useMemo(() => products.filter((p) => p.isVisible), [products]);

  const featuredProducts = useMemo(() => {
    const prioritized = [...visibleProducts].sort(
      (a, b) =>
        Number(b.isBestSeller || b.isTrending || b.isNewArrival) -
        Number(a.isBestSeller || a.isTrending || a.isNewArrival)
    );
    return prioritized.slice(0, Math.max(8, Math.min(visibleProducts.length, 8)));
  }, [visibleProducts]);

  const flashSaleProducts = useMemo(
    () =>
      visibleProducts
        .filter((p) => productHasCategory(p, 'Flash Deals') || p.isFlashSale || p.oldPrice > p.price)
        .slice(0, 4),
    [visibleProducts]
  );

  const filteredProducts = useMemo(() => {
    let list = visibleProducts;
    if (selectedCategory === 'Flash Deals') {
      list = list.filter(
        (p) => productHasCategory(p, 'Flash Deals') || p.isFlashSale || p.oldPrice > p.price
      );
    } else if (selectedCategory === 'New Arrivals') {
      list = list.filter((p) => productHasCategory(p, 'New Arrivals') || p.isNewArrival);
    } else if (selectedCategory !== 'All') {
      list = list.filter((p) => productHasCategory(p, selectedCategory));
    }
    if (collectionTab === 'Trending') list = list.filter((p) => p.isTrending);
    if (collectionTab === 'Best Sellers') list = list.filter((p) => p.isBestSeller);
    if (collectionTab === 'New Arrivals') list = list.filter((p) => p.isNewArrival);

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      list = list.filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          getProductCategories(p).some((c) => c.toLowerCase().includes(q)) ||
          p.description.toLowerCase().includes(q)
      );
    }

    const sorted = [...list];
    if (sortBy === 'price-asc') sorted.sort((a, b) => a.price - b.price);
    else if (sortBy === 'price-desc') sorted.sort((a, b) => b.price - a.price);
    else if (sortBy === 'newest' || (sortBy === 'featured' && selectedCategory === 'New Arrivals')) {
      sorted.sort((a, b) => {
        const aMs = getTimestampMs(a.createdAt);
        const bMs = getTimestampMs(b.createdAt);
        if (Math.abs(bMs - aMs) > 5000) return bMs - aMs;
        return Number(b.isNewArrival) - Number(a.isNewArrival);
      });
    } else if (sortBy === 'rating') sorted.sort((a, b) => b.ratingAvg - a.ratingAvg);
    return sorted;
  }, [visibleProducts, selectedCategory, collectionTab, searchQuery, sortBy]);

  const displayedTestimonials = useMemo(() => {
    const publishedLive = reviews
      .filter((r) => r.status !== 'hidden' && r.comment.trim().length > 10)
      .slice(0, 3)
      .map((r) => ({
        id: r.id,
        name: r.userName || 'Verified Shopper',
        location: 'Verified House of Omotuns Buyer',
        rating: r.rating,
        quote: r.comment,
      }));
    if (publishedLive.length >= 3) return publishedLive;
    return [...publishedLive, ...STORE_TESTIMONIALS.slice(0, 3 - publishedLive.length)];
  }, [reviews]);

  const faqItems = useMemo(
    () => [
      {
        question: 'How do I pay for my order on House of Omotuns?',
        answer: `All orders on House of Omotuns are paid via Bank Transfer to ${settings.bankName} (${settings.bankAccountName} · ${settings.bankAccountNumber}). Simply transfer your exact order total at checkout, upload a screenshot or PDF of your payment receipt, and our admin verifies and confirms your order promptly.`,
      },
      {
        question: 'How fast is delivery within Lagos and across other Nigerian states?',
        answer: `Lagos & Ifo/Sango doorstep delivery arrives within 1–2 business days at ${formatNaira(
          settings.lagosDeliveryFee
        )}. Interstate nationwide waybill deliveries arrive within 2–4 business days at ${formatNaira(
          settings.interstateDeliveryFee
        )} + ₦500 park fee. Orders above ${formatNaira(settings.freeDeliveryThreshold)} qualify for FREE delivery.`,
      },
      {
        question: 'Where is your physical store and can I pick up my order for free?',
        answer: `Yes! Store pickup is 100% FREE (₦0) at our showroom: ${settings.pickupAddress}. Pickup hours are Monday to Saturday, 10:00 AM to 5:00 PM WAT once your payment is verified.`,
      },
      {
        question: 'How do I track my order after uploading my payment receipt?',
        answer:
          'You can monitor live progress anytime from the Track Order page or your Account Order History using your Order Reference (e.g. HOO-2026-XXXX) and email address. Every milestone updates from Payment Verified through Processing, Shipped, and Delivered.',
      },
      {
        question: 'What is your return, exchange, and refund policy?',
        answer:
          'Eligible unused items in original packaging with tags intact can be returned or exchanged within 7 days of delivery. Once inspected and approved, refunds are paid back to your bank account within 3–5 business days.',
      },
      {
        question: 'Can I confirm product colors, sizes, or stock before ordering?',
        answer:
          'Yes! Each product page shows live stock counts per color and size. You can also ask Omotuns (our pink shopping assistant at the bottom-right) or message us on WhatsApp at +234 802 666 4757 or call +234 808 372 3275.',
      },
    ],
    [settings]
  );

  const handleCategoryPick = (cat: CategoryName | 'All') => {
    setSelectedCategory(cat);
    if (mode === 'home') {
      const el = document.getElementById('catalog-section');
      el?.scrollIntoView({ behavior: 'smooth' });
    }
  };

  const handlePromoAction = (promo: PromoBanner) => {
    const raw = (promo.buttonLink || 'All').trim();
    if (!raw || raw.toLowerCase() === 'all') {
      setSelectedCategory('All');
      const el = document.getElementById('catalog-section');
      if (el) el.scrollIntoView({ behavior: 'smooth' });
      else navigate('shop', { category: 'All' });
      return;
    }
    const matchedCategory = CATEGORIES.find(
      (cat) => cat.toLowerCase() === raw.toLowerCase()
    );
    if (matchedCategory) {
      handleCategoryPick(matchedCategory);
      return;
    }
    if (raw === '/shop' || raw === 'shop') {
      navigate('shop', { category: 'All' });
      return;
    }
    if (raw.startsWith('/product/')) {
      const pid = decodeURIComponent(raw.slice('/product/'.length));
      if (pid) {
        navigate('product', { productId: pid });
        return;
      }
    }
    if (raw.startsWith('/')) {
      const slug = raw.slice(1).toLowerCase();
      if (slug === 'blog') navigate('blog', { blogSlug: null });
      else if (slug === 'about') navigate('about');
      else if (slug === 'contact') navigate('contact');
      else if (slug === 'tracking') navigate('tracking');
      else navigate('shop', { category: 'All' });
      return;
    }
    setSelectedCategory('All');
    navigate('shop', { category: 'All' });
  };

  return (
    <div className="space-y-12 pb-16">
      {/* Light Pink Hero Section where the Exact Logo IS the Hero */}
      {mode === 'home' && banner.isActive && (
        <section className="w-full bg-gradient-to-b from-[#FCE7F3] via-[#FCE7F3] to-[#FFF1F2] border-b border-pink-200/70">
          <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-10 sm:pt-8 sm:pb-14 flex flex-col items-center text-center">
            <div className="w-full flex justify-center sm:justify-start mb-4">
              <LagosClock />
            </div>

            <p className="text-[11px] sm:text-xs font-semibold tracking-[0.22em] uppercase text-[#C9A227]">
              HOUSE OF OMOTUNS - VIP LUXURY EDIT
            </p>

            {/* Centered Hero Logo in seamless Light Pink circle (no shadow, no border) */}
            <div className="mt-5 sm:mt-6 w-full flex justify-center">
              <div className="w-[80%] max-w-[400px] sm:max-w-[480px] md:w-[540px] md:max-w-[580px] aspect-square rounded-full bg-[#FCE7F3] overflow-hidden flex items-center justify-center">
                <img
                  src={HERO_LOGO_URL}
                  alt="House of Omotuns — Shop Smart... Live Stylish..."
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-contain rounded-full"
                />
              </div>
            </div>

            <h1 className="mt-4 font-display text-xl sm:text-3xl font-semibold text-[#0A0A0A] tracking-wide">
              Shop Smart... Live Stylish...
            </h1>

            {/* Contact Strip Directly Under Logo (Black text, Pink icons) */}
            <div className="mt-5 w-full max-w-3xl pt-4 border-t border-pink-200/80">
              <ContactStrip variant="light" />
            </div>

            {/* Primary Hero CTAs */}
            <div className="mt-7 flex flex-wrap items-center justify-center gap-3.5">
              <a
                href="/shop"
                onClick={(e) => {
                  e.preventDefault();
                  navigate('shop', { category: 'All' });
                }}
                className="min-h-[48px] px-7 rounded-xl bg-[#EC4899] text-white text-sm font-semibold hover:bg-[#D4AF37] hover:text-[#0A0A0A] transition-colors inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>Shop New Arrivals</span>
                <ArrowRight className="w-4 h-4" />
              </a>
              <a
                href="/blog"
                onClick={(e) => {
                  e.preventDefault();
                  navigate('blog', { blogSlug: null });
                }}
                className="min-h-[48px] px-7 rounded-xl bg-white text-[#0A0A0A] text-sm font-semibold hover:bg-[#D4AF37] hover:text-[#0A0A0A] transition-colors whitespace-nowrap shrink-0 inline-flex items-center"
              >
                Read Style Journal
              </a>
            </div>

            <div className="mt-6 flex flex-wrap items-center justify-center gap-x-5 gap-y-1.5 text-xs text-zinc-700">
              <span>Nationwide Delivery &amp; Store Pickup</span>
              <span aria-hidden="true" className="text-[#C9A227]">·</span>
              <span>Bank Transfer · Upload Receipt</span>
              <span aria-hidden="true" className="text-[#C9A227]">·</span>
              <span className="text-[#C9A227] font-semibold">Signature Gold Standard</span>
            </div>
          </div>
        </section>
      )}

      {/* Compact 7 Categories Row (4/row mobile, 8/row desktop) */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-1">
        <div className="flex items-center justify-between gap-4 mb-2.5">
          <h2 className="font-display text-lg sm:text-xl font-semibold text-[#0A0A0A]">
            Shop by Category
          </h2>
          {selectedCategory !== 'All' && (
            <button
              type="button"
              onClick={() => handleCategoryPick('All')}
              className="text-xs font-semibold text-[#9A7210] hover:text-[#EC4899] whitespace-nowrap shrink-0 cursor-pointer"
            >
              View All Categories
            </button>
          )}
        </div>

        <div className="grid grid-cols-4 lg:grid-cols-8 gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={() => handleCategoryPick('All')}
            className={`group rounded-xl p-1.5 sm:p-2 border text-center transition-all cursor-pointer flex flex-col items-center justify-center min-h-[62px] sm:min-h-[68px] ${
              selectedCategory === 'All'
                ? 'bg-[#0A0A0A] border-[#D4AF37] text-[#D4AF37] shadow-sm'
                : 'bg-[#FFF1F2] border-pink-100 text-[#0A0A0A] hover:border-[#D4AF37]'
            }`}
          >
            <span
              className={`w-7 h-7 sm:w-8 sm:h-8 rounded-full flex items-center justify-center mb-1 shrink-0 ${
                selectedCategory === 'All' ? 'bg-[#D4AF37] text-[#0A0A0A]' : 'bg-[#FCE7F3] text-[#EC4899]'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
            </span>
            <span className="text-[12px] font-semibold leading-tight line-clamp-1">All Items</span>
          </button>

          {CATEGORIES.map((catName) => {
            const active = selectedCategory === catName;
            const iconMap: Record<CategoryName, React.ElementType> = {
              'Home & Kitchen Utensils & Appliances': CookingPot,
              'Baby & Kiddies': Baby,
              'Beauty & Wellness': Sparkles,
              'Home Comfort & Power': Fan,
              'Fashion & Accessories': Shirt,
              'Flash Deals': Flame,
              'New Arrivals': Star,
            };
            const Icon = iconMap[catName];
            return (
              <button
                key={catName}
                type="button"
                onClick={() => handleCategoryPick(catName)}
                className={`group rounded-xl p-1.5 sm:p-2 border text-center transition-all cursor-pointer flex flex-col items-center justify-center min-h-[62px] sm:min-h-[68px] ${
                  active
                    ? 'bg-[#0A0A0A] border-[#D4AF37] text-[#D4AF37] shadow-sm'
                    : 'bg-white border-pink-100 text-[#0A0A0A] hover:border-[#D4AF37] hover:bg-[#FFF1F2]/60'
                }`}
              >
                <span
                  className={`w-7 h-7 sm:w-8 sm:h-8 rounded-full flex items-center justify-center mb-1 shrink-0 ${
                    active
                      ? 'bg-[#D4AF37] text-[#0A0A0A]'
                      : 'bg-[#FFF1F2] text-[#EC4899] ring-1 ring-[#D4AF37]/25'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                </span>
                <span className="text-[12px] font-semibold leading-tight line-clamp-1">
                  {catName}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Auto-Scrolling Jumia/Konga-style Promo Carousel Directly Below Shop by Category */}
      {mode === 'home' && activePromos.length > 0 && (
        <section
          className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8"
          aria-label="Featured Store Promotions"
        >
          <div
            className="relative overflow-hidden rounded-2xl sm:rounded-3xl border border-[#D4AF37]/60 bg-gradient-to-r from-[#0A0A0A] via-[#260C18] to-[#BE185D] shadow-md"
            onMouseEnter={() => setPromoPaused(true)}
            onMouseLeave={() => setPromoPaused(false)}
            onTouchStart={(e) => {
              setPromoPaused(true);
              promoTouchStartX.current = e.touches[0]?.clientX ?? null;
            }}
            onTouchEnd={(e) => {
              const startX = promoTouchStartX.current;
              const endX = e.changedTouches[0]?.clientX;
              promoTouchStartX.current = null;
              if (startX !== null && typeof endX === 'number' && activePromos.length > 1) {
                const delta = endX - startX;
                if (delta < -40) {
                  setPromoSlide((prev) => (prev + 1) % activePromos.length);
                } else if (delta > 40) {
                  setPromoSlide((prev) => (prev - 1 + activePromos.length) % activePromos.length);
                }
              }
              setPromoPaused(false);
            }}
          >
            <div
              className="flex transition-transform duration-500 ease-out"
              style={{ transform: `translateX(-${promoSlide * 100}%)` }}
            >
              {activePromos.map((promo, idx) => {
                const slideKey = promo.id || `promo-${idx}`;
                const imgBroken = Boolean(failedPromoImgs[slideKey]);
                return (
                  <div
                    key={slideKey}
                    className={`w-full shrink-0 py-4 sm:py-6 ${
                      activePromos.length > 1 ? 'px-11 sm:px-16 pb-9 sm:pb-10' : 'px-5 sm:px-8'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-4 sm:gap-8">
                      <div className="flex-1 min-w-0">
                        <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#D4AF37]">
                          House of Omotuns Promo
                        </p>
                        <h2 className="mt-1 font-display text-lg sm:text-2xl lg:text-3xl font-bold text-white leading-tight text-balance">
                          {promo.title}
                        </h2>
                        {promo.subtitle && (
                          <p className="mt-1 text-xs sm:text-sm text-pink-100/90 max-w-2xl line-clamp-2 leading-relaxed">
                            {promo.subtitle}
                          </p>
                        )}
                        {promo.endsAt && (
                          <p className="mt-1.5 text-[11px] font-medium text-[#FDE68A] tabular-nums">
                            Offer valid until{' '}
                            {new Date(promo.endsAt).toLocaleDateString('en-NG', {
                              month: 'short',
                              day: 'numeric',
                              year: 'numeric',
                            })}
                          </p>
                        )}

                        <div className="mt-3.5 flex flex-wrap items-center gap-3">
                          {/^https?:\/\//i.test(promo.buttonLink || '') ? (
                            <a
                              href={promo.buttonLink}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="min-h-[40px] px-5 py-2 rounded-xl bg-[#D4AF37] text-[#0A0A0A] hover:bg-[#EC4899] hover:text-white text-xs sm:text-sm font-bold transition-colors inline-flex items-center gap-2 whitespace-nowrap shrink-0"
                            >
                              <span>{promo.buttonText || 'Shop Now'}</span>
                              <ArrowRight className="w-4 h-4" />
                            </a>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handlePromoAction(promo)}
                              className="min-h-[40px] px-5 py-2 rounded-xl bg-[#D4AF37] text-[#0A0A0A] hover:bg-[#EC4899] hover:text-white text-xs sm:text-sm font-bold transition-colors inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
                            >
                              <span>{promo.buttonText || 'Shop Now'}</span>
                              <ArrowRight className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="w-24 h-24 sm:w-36 sm:h-36 md:w-40 md:h-40 rounded-xl sm:rounded-2xl overflow-hidden border border-[#D4AF37]/60 bg-[#0A0A0A] shrink-0 shadow-lg">
                        {!imgBroken && promo.imageUrl ? (
                          <img
                            src={promo.imageUrl}
                            alt={promo.title}
                            referrerPolicy="no-referrer"
                            onError={() =>
                              setFailedPromoImgs((prev) => ({ ...prev, [slideKey]: true }))
                            }
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <img
                            src={BRAND_LOGO_URL}
                            alt="House of Omotuns"
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-contain p-2"
                          />
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {activePromos.length > 1 && (
              <>
                <button
                  type="button"
                  onClick={() =>
                    setPromoSlide((prev) => (prev - 1 + activePromos.length) % activePromos.length)
                  }
                  aria-label="Previous promo"
                  className="absolute left-2 sm:left-3 top-1/2 -translate-y-1/2 z-20 w-8 h-8 sm:w-10 sm:h-10 rounded-full bg-[#0A0A0A]/80 border border-[#D4AF37]/60 text-[#D4AF37] hover:bg-[#D4AF37] hover:text-[#0A0A0A] flex items-center justify-center transition-colors cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4 sm:w-5 sm:h-5" />
                </button>
                <button
                  type="button"
                  onClick={() => setPromoSlide((prev) => (prev + 1) % activePromos.length)}
                  aria-label="Next promo"
                  className="absolute right-2 sm:right-3 top-1/2 -translate-y-1/2 z-20 w-8 h-8 sm:w-10 sm:h-10 rounded-full bg-[#0A0A0A]/80 border border-[#D4AF37]/60 text-[#D4AF37] hover:bg-[#D4AF37] hover:text-[#0A0A0A] flex items-center justify-center transition-colors cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4 sm:w-5 sm:h-5" />
                </button>

                <div
                  className="absolute bottom-2.5 left-1/2 -translate-x-1/2 z-20 flex items-center gap-1.5"
                  role="tablist"
                  aria-label="Promo slides"
                >
                  {activePromos.map((promo, idx) => (
                    <button
                      key={promo.id || idx}
                      type="button"
                      role="tab"
                      aria-selected={promoSlide === idx}
                      aria-label={`View promo ${idx + 1}`}
                      onClick={() => setPromoSlide(idx)}
                      className={`h-2 rounded-full transition-all cursor-pointer ${
                        promoSlide === idx
                          ? 'w-6 bg-[#D4AF37]'
                          : 'w-2 bg-white/40 hover:bg-white/75'
                      }`}
                    />
                  ))}
                </div>
              </>
            )}
          </div>
        </section>
      )}

      {/* Flash Sales Section (shown on Home mode when flash sale items exist) */}
      {mode === 'home' && flashSaleProducts.length > 0 && (
        <section id="flash-sales-section" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="rounded-3xl bg-[#FFF1F2] border border-[#D4AF37]/40 p-5 sm:p-8">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6 pb-4 border-b border-[#D4AF37]/25">
              <div>
                <p className="text-xs font-semibold uppercase tracking-widest text-[#9A7210]">
                  Limited Time VIP Edit
                </p>
                <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[#0A0A0A] mt-0.5">
                  Flash Sales
                </h2>
              </div>

              <div className="flex items-center gap-3">
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-700">
                  <Clock className="w-4 h-4 text-[#9A7210]" />
                  Ends in
                </span>
                <div className="flex items-center gap-1.5 font-mono text-sm font-semibold tabular-nums">
                  <span className="bg-[#0A0A0A] text-[#D4AF37] border border-[#D4AF37]/50 px-2.5 py-1.5 rounded-lg">
                    {countdown.hours}h
                  </span>
                  <span className="text-[#9A7210]">:</span>
                  <span className="bg-[#0A0A0A] text-[#D4AF37] border border-[#D4AF37]/50 px-2.5 py-1.5 rounded-lg">
                    {countdown.mins}m
                  </span>
                  <span className="text-[#9A7210]">:</span>
                  <span className="bg-[#EC4899] text-white px-2.5 py-1.5 rounded-lg">
                    {countdown.secs}s
                  </span>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {flashSaleProducts.map((product) => (
                <ProductCard key={product.id} product={product} />
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Featured Products Row (8+ Featured Picks when catalog has more than 8 items) */}
      {mode === 'home' && visibleProducts.length > 8 && (
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-end justify-between gap-4 mb-5">
            <div>
              <p className="text-xs font-semibold uppercase tracking-widest text-[#9A7210]">
                Handpicked Customer Favorites
              </p>
              <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[#0A0A0A] mt-0.5">
                Featured Products
              </h2>
            </div>
            <a
              href="/shop"
              onClick={(e) => {
                e.preventDefault();
                navigate('shop', { category: 'All' });
              }}
              className="text-xs font-semibold text-[#EC4899] hover:text-[#9A7210] inline-flex items-center gap-1 whitespace-nowrap shrink-0"
            >
              <span>View Full Catalog</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </a>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {featuredProducts.map((product) => (
              <ProductCard key={`feat-${product.id}`} product={product} />
            ))}
          </div>
        </section>
      )}

      {/* Reserved hidden ad slot between products */}
      <AdSlot slotId="between-products" />

      {/* Curated Collections & Filterable Catalog */}
      <section id="catalog-section" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-5 border-b border-[#D4AF37]/30">
          <div>
            <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[#0A0A0A]">
              {selectedCategory === 'All'
                ? mode === 'home' && visibleProducts.length <= 8
                  ? 'Featured Products & Curated Boutique'
                  : 'Curated Boutique'
                : selectedCategory}
            </h2>
            <p className="text-xs sm:text-sm text-zinc-500 mt-1 tabular-nums flex items-center flex-wrap gap-2">
              <span>
                {filteredProducts.length} {filteredProducts.length === 1 ? 'piece' : 'pieces'} available
                {searchQuery ? ` · Matching "${searchQuery}"` : ''}
              </span>
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="text-xs font-semibold text-[#EC4899] hover:underline cursor-pointer"
                >
                  Clear search
                </button>
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {/* Collection Tabs */}
            <div className="flex items-center gap-1 p-1 bg-[#FFF1F2] rounded-xl border border-[#D4AF37]/30 overflow-x-auto max-w-full">
              {(['All', 'Trending', 'Best Sellers', 'New Arrivals'] as CollectionTab[]).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setCollectionTab(tab)}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    collectionTab === tab
                      ? 'bg-[#0A0A0A] text-[#D4AF37] shadow-sm'
                      : 'text-zinc-700 hover:text-[#0A0A0A]'
                  }`}
                >
                  {tab}
                </button>
              ))}
            </div>

            {/* Sort Select */}
            <div className="flex items-center gap-1.5">
              <SlidersHorizontal className="w-4 h-4 text-[#9A7210]" aria-hidden="true" />
              <label htmlFor="catalog-sort-select" className="text-xs font-medium text-zinc-600">
                Sort:
              </label>
              <select
                id="catalog-sort-select"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as SortOption)}
                aria-label="Sort products"
                className="h-9 px-3 rounded-xl border border-[#D4AF37]/40 bg-white text-xs font-medium text-[#0A0A0A] focus:outline-none focus:border-[#EC4899] cursor-pointer"
              >
                <option value="featured">Featured</option>
                <option value="price-asc">Price: Low to High</option>
                <option value="price-desc">Price: High to Low</option>
                <option value="newest">Newest Arrivals</option>
                <option value="rating">Top Rated</option>
              </select>
            </div>
          </div>
        </div>

        {filteredProducts.length === 0 ? (
          visibleProducts.length === 0 ? (
            <div className="mt-6 space-y-6">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                {categories.slice(0, 6).map((cat) => (
                  <a
                    key={cat.id}
                    href="/shop"
                    onClick={(e) => {
                      e.preventDefault();
                      setSelectedCategory(cat.name);
                      navigate('shop', { category: cat.name });
                    }}
                    className="group rounded-2xl bg-white border border-[#D4AF37]/30 overflow-hidden hover:border-[#EC4899] transition-all flex flex-col"
                  >
                    <div className="aspect-[16/9] bg-[#FFF1F2] overflow-hidden">
                      <img
                        src={resolveBrandAssetUrl(cat.image)}
                        alt={cat.name}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      />
                    </div>
                    <div className="p-4 flex-1 flex flex-col justify-between">
                      <div>
                        <h3 className="font-display text-lg font-semibold text-[#0A0A0A] group-hover:text-[#EC4899]">
                          {cat.name}
                        </h3>
                        <p className="text-xs text-zinc-600 mt-1 leading-relaxed">{cat.description}</p>
                      </div>
                      <span className="mt-3 text-xs font-bold text-[#9A7210] inline-flex items-center gap-1">
                        Explore Collection <ArrowRight className="w-3.5 h-3.5" />
                      </span>
                    </div>
                  </a>
                ))}
              </div>
              {isAdmin && (
                <div className="text-center">
                  <button
                    type="button"
                    onClick={() => navigate('admin')}
                    className="px-5 py-2.5 rounded-xl bg-[#EC4899] text-white text-sm font-semibold hover:bg-[#D4AF37] hover:text-[#0A0A0A] transition-colors cursor-pointer"
                  >
                    Manage Store Inventory in Admin
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="py-16 text-center bg-[#FFF1F2]/60 rounded-3xl border border-[#D4AF37]/30 mt-6 px-4">
              <Search className="w-8 h-8 text-[#EC4899] mx-auto mb-3" />
              <h3 className="font-display text-xl font-semibold text-[#0A0A0A]">No matching pieces found</h3>
              <p className="text-sm text-zinc-500 mt-1 max-w-md mx-auto">
                Try clearing your search or switching back to all categories to explore our full collection.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSelectedCategory('All');
                  setCollectionTab('All');
                  setSearchQuery('');
                }}
                className="mt-5 px-5 py-2.5 rounded-xl bg-[#EC4899] text-white text-sm font-semibold hover:bg-[#D4AF37] hover:text-[#0A0A0A] transition-colors cursor-pointer"
              >
                Reset Filters
              </button>
            </div>
          )
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5 mt-6">
            {filteredProducts.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
        )}
      </section>

      {/* Editorial, Trust & FAQ Sections on Homepage */}
      {mode === 'home' && (
        <>
          {/* About House of Omotuns Snippet */}
          <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="rounded-3xl bg-gradient-to-br from-[#FFF1F2] via-white to-[#FCE7F3]/50 border border-[#D4AF37]/35 p-6 sm:p-10 grid md:grid-cols-12 gap-6 items-center">
              <div className="md:col-span-4 flex justify-center">
                <img
                  src={BRAND_LOGO_URL}
                  alt="House of Omotuns Showroom Emblem"
                  referrerPolicy="no-referrer"
                  className="w-32 h-32 sm:w-40 sm:h-40 rounded-full object-contain bg-[#0A0A0A] ring-2 ring-[#D4AF37] shadow-md"
                />
              </div>
              <div className="md:col-span-8 space-y-3 text-center md:text-left">
                <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#9A7210]">
                  About House of Omotuns
                </p>
                <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[#0A0A0A]">
                  Curated Fashion, Home Essentials &amp; Everyday Luxury in Lagos
                </h2>
                <p className="text-sm text-zinc-700 leading-relaxed">
                  Operating from our Lagos showroom at <strong>{settings.pickupAddress}</strong>, House of Omotuns brings together classy fashion pieces, kitchen appliances, beauty &amp; wellness favorites, and kids essentials at fair Naira prices. Every order is carefully verified before dispatch so you shop with confidence.
                </p>
                <div className="pt-1 flex flex-wrap justify-center md:justify-start gap-3">
                  <a
                    href="/about"
                    onClick={(e) => {
                      e.preventDefault();
                      navigate('about');
                    }}
                    className="min-h-[42px] px-5 rounded-xl bg-[#0A0A0A] text-[#D4AF37] text-xs sm:text-sm font-semibold hover:bg-[#D4AF37] hover:text-[#0A0A0A] transition-colors inline-flex items-center gap-2"
                  >
                    <span>Read Our Full Story</span>
                    <ArrowRight className="w-4 h-4" />
                  </a>
                  <a
                    href="/contact"
                    onClick={(e) => {
                      e.preventDefault();
                      navigate('contact');
                    }}
                    className="min-h-[42px] px-5 rounded-xl bg-white border border-pink-200 text-[#0A0A0A] text-xs sm:text-sm font-semibold hover:border-[#EC4899] transition-colors inline-flex items-center gap-2"
                  >
                    <MapPin className="w-4 h-4 text-[#EC4899]" />
                    <span>Visit or Contact Us</span>
                  </a>
                </div>
              </div>
            </div>
          </section>

          {/* Why Shop With Us */}
          <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="text-center max-w-2xl mx-auto mb-6">
              <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#9A7210]">
                The Omotuns Standard
              </p>
              <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[#0A0A0A] mt-1">
                Why Shop With Us
              </h2>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="rounded-2xl bg-white border border-pink-100 p-5 space-y-2 shadow-xs">
                <span className="w-10 h-10 rounded-xl bg-[#FFF1F2] text-[#EC4899] flex items-center justify-center">
                  <Award className="w-5 h-5" />
                </span>
                <h3 className="text-sm font-bold text-[#0A0A0A]">Quality Inspected Items</h3>
                <p className="text-xs text-zinc-600 leading-relaxed">
                  Every dress, bag, wristwatch, and home appliance is checked by hand before dispatch so what you order is what arrives.
                </p>
              </div>
              <div className="rounded-2xl bg-white border border-pink-100 p-5 space-y-2 shadow-xs">
                <span className="w-10 h-10 rounded-xl bg-[#FFF1F2] text-[#9A7210] flex items-center justify-center">
                  <Truck className="w-5 h-5" />
                </span>
                <h3 className="text-sm font-bold text-[#0A0A0A]">Fast Lagos &amp; Nationwide Shipping</h3>
                <p className="text-xs text-zinc-600 leading-relaxed">
                  1–2 business days within Lagos, 2–4 days interstate via trusted waybill, and 100% free pickup in Ojokoro.
                </p>
              </div>
              <div className="rounded-2xl bg-white border border-pink-100 p-5 space-y-2 shadow-xs">
                <span className="w-10 h-10 rounded-xl bg-[#FFF1F2] text-[#EC4899] flex items-center justify-center">
                  <ShieldCheck className="w-5 h-5" />
                </span>
                <h3 className="text-sm font-bold text-[#0A0A0A]">Verified Bank Transfer Security</h3>
                <p className="text-xs text-zinc-600 leading-relaxed">
                  No hidden card surcharges—pay securely to OMOTUNS BEAUTY WORLD (Moniepoint) with receipt confirmation and live order tracking.
                </p>
              </div>
              <div className="rounded-2xl bg-white border border-pink-100 p-5 space-y-2 shadow-xs">
                <span className="w-10 h-10 rounded-xl bg-[#FFF1F2] text-[#9A7210] flex items-center justify-center">
                  <Headphones className="w-5 h-5" />
                </span>
                <h3 className="text-sm font-bold text-[#0A0A0A]">Real Human Care &amp; 7-Day Returns</h3>
                <p className="text-xs text-zinc-600 leading-relaxed">
                  Direct phone, WhatsApp, and Omotuns assistant support Monday to Saturday, backed by a transparent 7-day exchange policy.
                </p>
              </div>
            </div>
          </section>

          {/* Customer Testimonials / Verified Reviews */}
          <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="flex items-end justify-between gap-4 mb-6">
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#9A7210]">
                  Loved Across Nigeria
                </p>
                <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[#0A0A0A] mt-1">
                  Customer Testimonials &amp; Reviews
                </h2>
              </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              {displayedTestimonials.map((item) => (
                <div
                  key={item.id}
                  className="rounded-2xl bg-[#FFF1F2]/60 border border-[#D4AF37]/30 p-5 flex flex-col justify-between gap-4"
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-0.5">
                        {[1, 2, 3, 4, 5].map((s) => (
                          <Star
                            key={s}
                            className={`w-4 h-4 ${
                              s <= Math.round(item.rating)
                                ? 'fill-[#D4AF37] text-[#D4AF37]'
                                : 'text-zinc-300'
                            }`}
                          />
                        ))}
                      </div>
                      <Quote className="w-4 h-4 text-[#EC4899]/60" />
                    </div>
                    <p className="text-xs sm:text-sm text-zinc-700 leading-relaxed">
                      &ldquo;{item.quote}&rdquo;
                    </p>
                  </div>
                  <div className="pt-3 border-t border-pink-200/60">
                    <p className="text-xs font-bold text-[#0A0A0A]">{item.name}</p>
                    <p className="text-[11px] text-zinc-500">{item.location}</p>
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Journal / Blog Highlights */}
          <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="flex items-end justify-between gap-4 mb-6">
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#9A7210] inline-flex items-center gap-1.5">
                  <BookOpen className="w-3.5 h-3.5 text-[#EC4899]" />
                  <span>Shopping &amp; Style Journal</span>
                </p>
                <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[#0A0A0A] mt-1">
                  Helpful Guides for Smart Shoppers
                </h2>
              </div>
              <a
                href="/blog"
                onClick={(e) => {
                  e.preventDefault();
                  navigate('blog', { blogSlug: null });
                }}
                className="text-xs font-semibold text-[#EC4899] hover:text-[#9A7210] inline-flex items-center gap-1 whitespace-nowrap shrink-0"
              >
                <span>Read All 5 Articles</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </a>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              {BLOG_ARTICLES.slice(0, 3).map((article) => (
                <a
                  key={article.slug}
                  href={`/blog/${article.slug}`}
                  onClick={(e) => {
                    e.preventDefault();
                    navigate('blog', { blogSlug: article.slug });
                  }}
                  className="group bg-white rounded-2xl border border-pink-100 overflow-hidden hover:border-[#D4AF37] transition-all flex flex-col"
                >
                  <div className="aspect-[16/10] bg-[#FFF1F2] overflow-hidden">
                    <img
                      src={article.coverImage}
                      alt={article.coverAlt}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                  </div>
                  <div className="p-4 flex-1 flex flex-col justify-between gap-2">
                    <div>
                      <span className="text-[11px] font-semibold text-[#EC4899]">
                        {article.category} · {article.readTime}
                      </span>
                      <h3 className="mt-1 text-sm font-bold text-[#0A0A0A] line-clamp-2 group-hover:text-[#EC4899]">
                        {article.title}
                      </h3>
                      <p className="mt-1.5 text-xs text-zinc-600 line-clamp-2">{article.excerpt}</p>
                    </div>
                    <span className="text-xs font-bold text-[#9A7210] inline-flex items-center gap-1 pt-1">
                      Read Guide <ArrowRight className="w-3.5 h-3.5" />
                    </span>
                  </div>
                </a>
              ))}
            </div>
          </section>

          {/* Frequently Asked Questions (6+ Questions) */}
          <section className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="text-center mb-6">
              <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#9A7210]">
                Answers Before You Order
              </p>
              <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[#0A0A0A] mt-1">
                Frequently Asked Questions
              </h2>
            </div>
            <div className="space-y-3">
              {faqItems.map((faq, idx) => {
                const isOpen = openFaqIdx === idx;
                return (
                  <div
                    key={faq.question}
                    className="rounded-2xl bg-white border border-pink-100 overflow-hidden"
                  >
                    <button
                      type="button"
                      onClick={() => setOpenFaqIdx(isOpen ? null : idx)}
                      aria-expanded={isOpen}
                      className="w-full px-5 py-4 text-left flex items-center justify-between gap-4 hover:bg-[#FFF1F2]/50 transition-colors cursor-pointer"
                    >
                      <span className="text-sm font-semibold text-[#0A0A0A]">{faq.question}</span>
                      <ChevronDown
                        className={`w-4 h-4 text-[#EC4899] shrink-0 transition-transform ${
                          isOpen ? 'rotate-180' : ''
                        }`}
                      />
                    </button>
                    {isOpen && (
                      <div className="px-5 pb-4 text-xs sm:text-sm text-zinc-600 leading-relaxed border-t border-pink-50 pt-3">
                        {faq.answer}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        </>
      )}
    </div>
  );
};

