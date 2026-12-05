import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Baby,
  Clock,
  CookingPot,
  Fan,
  Flame,
  LayoutGrid,
  Search,
  Shirt,
  SlidersHorizontal,
  Sparkles,
  Star,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { CATEGORIES, CategoryName, HERO_LOGO_URL } from '../types';
import { ContactStrip } from './ContactStrip';
import { LagosClock } from './LagosClock';
import { ProductCard } from './ProductCard';

type CollectionTab = 'All' | 'Trending' | 'Best Sellers' | 'New Arrivals';
type SortOption = 'featured' | 'price-asc' | 'price-desc' | 'newest' | 'rating';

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
    banner,
    selectedCategory,
    setSelectedCategory,
    searchQuery,
    setSearchQuery,
    navigate,
    isAdmin,
  } = useStore();

  const [collectionTab, setCollectionTab] = useState<CollectionTab>('All');
  const [sortBy, setSortBy] = useState<SortOption>('featured');
  const [countdown, setCountdown] = useState({ hours: '14', mins: '32', secs: '45' });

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

  const flashSaleProducts = useMemo(
    () => visibleProducts.filter((p) => p.isFlashSale || p.oldPrice > p.price).slice(0, 4),
    [visibleProducts]
  );

  const filteredProducts = useMemo(() => {
    let list = visibleProducts;
    if (selectedCategory === 'Flash Deals') {
      list = list.filter((p) => p.category === 'Flash Deals' || p.isFlashSale || p.oldPrice > p.price);
    } else if (selectedCategory === 'New Arrivals') {
      list = list.filter((p) => p.category === 'New Arrivals' || p.isNewArrival);
    } else if (selectedCategory !== 'All') {
      list = list.filter((p) => p.category === selectedCategory);
    }
    if (collectionTab === 'Trending') list = list.filter((p) => p.isTrending);
    if (collectionTab === 'Best Sellers') list = list.filter((p) => p.isBestSeller);
    if (collectionTab === 'New Arrivals') list = list.filter((p) => p.isNewArrival);

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      list = list.filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.category.toLowerCase().includes(q) ||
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

  const handleCategoryPick = (cat: CategoryName | 'All') => {
    setSelectedCategory(cat);
    if (mode === 'home') {
      const el = document.getElementById('catalog-section');
      el?.scrollIntoView({ behavior: 'smooth' });
    }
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

            <p className="mt-4 font-display text-lg sm:text-2xl font-medium text-[#0A0A0A] tracking-wide">
              Shop Smart... Live Stylish...
            </p>

            {/* Contact Strip Directly Under Logo (Black text, Pink icons) */}
            <div className="mt-5 w-full max-w-3xl pt-4 border-t border-pink-200/80">
              <ContactStrip variant="light" />
            </div>

            {/* Primary Hero CTAs */}
            <div className="mt-7 flex flex-wrap items-center justify-center gap-3.5">
              <button
                type="button"
                onClick={() => navigate('shop', { category: 'All' })}
                className="min-h-[48px] px-7 rounded-xl bg-[#EC4899] text-white text-sm font-semibold hover:bg-[#D4AF37] hover:text-[#0A0A0A] transition-colors inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>Shop New Arrivals</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  const el = document.getElementById('flash-sales-section');
                  el?.scrollIntoView({ behavior: 'smooth' });
                }}
                className="min-h-[48px] px-7 rounded-xl bg-white text-[#0A0A0A] text-sm font-semibold hover:bg-[#D4AF37] hover:text-[#0A0A0A] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Explore Flash Deals
              </button>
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

      {/* 7 Categories Row */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-2">
        <div className="flex items-end justify-between gap-4 mb-5">
          <div>
            <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[#0A0A0A]">
              Shop by Category
            </h2>
            <p className="text-xs sm:text-sm text-zinc-500 mt-1">
              Home &amp; Kitchen, Baby &amp; Kiddies, Beauty &amp; Wellness, Comfort &amp; Power, Fashion, Flash Deals &amp; New Arrivals
            </p>
          </div>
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

        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3">
          <button
            type="button"
            onClick={() => handleCategoryPick('All')}
            className={`group rounded-2xl p-3 border text-center transition-all cursor-pointer flex flex-col items-center justify-center min-h-[112px] ${
              selectedCategory === 'All'
                ? 'bg-[#0A0A0A] border-[#D4AF37] text-[#D4AF37] shadow-sm'
                : 'bg-[#FFF1F2] border-pink-100 text-[#0A0A0A] hover:border-[#D4AF37]'
            }`}
          >
            <span
              className={`w-11 h-11 rounded-full flex items-center justify-center mb-2 ${
                selectedCategory === 'All' ? 'bg-[#D4AF37] text-[#0A0A0A]' : 'bg-[#FCE7F3] text-[#EC4899]'
              }`}
            >
              <LayoutGrid className="w-5 h-5" />
            </span>
            <span className="text-xs font-semibold leading-tight">All Items</span>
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
                className={`group rounded-2xl p-3 border text-center transition-all cursor-pointer flex flex-col items-center justify-center min-h-[112px] ${
                  active
                    ? 'bg-[#0A0A0A] border-[#D4AF37] text-[#D4AF37] shadow-sm'
                    : 'bg-white border-pink-100 text-[#0A0A0A] hover:border-[#D4AF37] hover:bg-[#FFF1F2]/60'
                }`}
              >
                <span
                  className={`w-11 h-11 rounded-full flex items-center justify-center mb-2 shrink-0 ${
                    active
                      ? 'bg-[#D4AF37] text-[#0A0A0A]'
                      : 'bg-[#FFF1F2] text-[#EC4899] ring-1 ring-[#D4AF37]/25'
                  }`}
                >
                  <Icon className="w-5 h-5" />
                </span>
                <span className="text-[11px] font-semibold leading-snug line-clamp-2">
                  {catName}
                </span>
              </button>
            );
          })}
        </div>
      </section>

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

      {/* Curated Collections & Filterable Catalog */}
      <section id="catalog-section" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-5 border-b border-[#D4AF37]/30">
          <div>
            <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[#0A0A0A]">
              {selectedCategory === 'All' ? 'Curated Boutique' : selectedCategory}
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
            <div className="py-16 text-center bg-[#FFF1F2]/60 rounded-3xl border border-[#D4AF37]/30 mt-6 px-4">
              <Sparkles className="w-8 h-8 text-[#EC4899] mx-auto mb-3" />
              <h3 className="font-display text-xl font-semibold text-[#0A0A0A]">
                Boutique Collection Coming Soon
              </h3>
              <p className="text-sm text-zinc-500 mt-1 max-w-md mx-auto">
                Our curated House of Omotuns pieces are being prepared for you. Check back shortly!
              </p>
              {isAdmin && (
                <button
                  type="button"
                  onClick={() => navigate('admin')}
                  className="mt-5 px-5 py-2.5 rounded-xl bg-[#EC4899] text-white text-sm font-semibold hover:bg-[#D4AF37] hover:text-[#0A0A0A] transition-colors cursor-pointer"
                >
                  Add Product in Admin
                </button>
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
    </div>
  );
};
