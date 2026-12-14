import React, { useState } from 'react';
import { Heart, Play, Share2, ShoppingBag, Star, Trash2 } from 'lucide-react';
import { BRAND_LOGO_URL, getProductCategories, Product } from '../types';
import { useStore } from '../context/StoreContext';
import { calcDiscountPercent, formatNaira } from '../utils/format';
import { getFullProductDescription, getReliableProductImage } from '../utils/productCopy';
import { triggerProductShare } from '../utils/share';
import {
  getColorVariants,
  getProductTotalStock,
  getVariantTotalStock,
  guessColorHex,
  hasColorVariants,
} from '../utils/variants';

interface ProductCardProps {
  product: Product;
}

export const ProductCard: React.FC<ProductCardProps> = ({ product }) => {
  const { navigate, addToCart, wishlistIds, toggleWishlist, showToast, isAdmin, deleteProduct, reviews } =
    useStore();
  const [imgError, setImgError] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  const visibleReviews = reviews.filter(
    (r) => r.productId === product.id && r.status !== 'hidden'
  );
  const displayRatingAvg =
    visibleReviews.length > 0
      ? visibleReviews.reduce((sum, r) => sum + r.rating, 0) / visibleReviews.length
      : product.ratingAvg;
  const displayReviewCount =
    visibleReviews.length > 0 ? visibleReviews.length : product.reviewCount;

  React.useEffect(() => {
    setImgError(false);
    setConfirmingDelete(false);
  }, [product.id, product.images]);

  const isWishlisted = wishlistIds.includes(product.id);
  const discount = calcDiscountPercent(product.price, product.oldPrice);
  const totalStock = getProductTotalStock(product);
  const isSoldOut = totalStock <= 0;
  const usesVariants = hasColorVariants(product);
  const variants = usesVariants ? getColorVariants(product) : [];
  const needsColorChoice = usesVariants || product.colors.length > 1;

  const openProduct = () => {
    navigate('product', { productId: product.id });
  };

  const handleQuickAdd = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (isSoldOut) return;
    if (needsColorChoice) {
      showToast('Please select a color', 'info');
      openProduct();
      return;
    }
    const defaultSize = product.sizes[0] || 'Standard';
    const defaultColor = product.colors[0] || 'Signature Pink';
    void addToCart(product, defaultSize, defaultColor, 1);
  };

  const handleToggleWish = (e: React.MouseEvent) => {
    e.stopPropagation();
    void toggleWishlist(product.id);
  };

  const handleShareCard = (e: React.MouseEvent) => {
    e.stopPropagation();
    void triggerProductShare({ name: product.name, price: product.price }, showToast);
  };

  const primaryImage = getReliableProductImage(product);
  const richDescription = getFullProductDescription(product);

  return (
    <article
      role="button"
      tabIndex={0}
      onClick={openProduct}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          openProduct();
        }
      }}
      className="group bg-white rounded-2xl border border-[#D4AF37]/25 overflow-hidden flex flex-col transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md hover:border-[#D4AF37]/60 cursor-pointer touch-manipulation select-none"
    >
      {/* Image Canvas */}
      <div className="relative aspect-[4/3] bg-[#FFF1F2]/70 overflow-hidden">
        {!imgError && primaryImage ? (
          <img
            src={primaryImage}
            alt={product.name}
            referrerPolicy="no-referrer"
            onError={() => setImgError(true)}
            className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
            loading="lazy"
          />
        ) : (
          <div className="w-full h-full bg-[#0A0A0A] flex flex-col items-center justify-center p-4 text-center">
            <img
              src={BRAND_LOGO_URL}
              alt={product.name}
              referrerPolicy="no-referrer"
              className="w-16 h-16 rounded-full object-contain ring-1 ring-[#D4AF37] mb-2"
            />
            <span className="text-xs font-medium text-[#D4AF37] line-clamp-1">{product.name}</span>
          </div>
        )}

        {/* Single clean corner tag in Gold & Black */}
        {isSoldOut ? (
          <span className="absolute top-3 left-3 bg-[#0A0A0A] text-white text-[11px] font-semibold px-2.5 py-1 rounded-lg border border-[#D4AF37]/40">
            Sold Out
          </span>
        ) : discount > 0 ? (
          <span className="absolute top-3 left-3 bg-[#0A0A0A] text-[#D4AF37] text-[11px] font-semibold tabular-nums px-2.5 py-1 rounded-lg border border-[#D4AF37]/60">
            -{discount}% VIP
          </span>
        ) : null}

        {/* Top-Right Share (left) + Wishlist Heart (right) white circles */}
        <div className="absolute top-2 right-2 flex items-center gap-1.5 z-10">
          <button
            type="button"
            onClick={handleShareCard}
            aria-label={`Share ${product.name}`}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full bg-white/95 backdrop-blur-sm text-[#0A0A0A] hover:text-[#EC4899] shadow-sm transition-colors cursor-pointer"
          >
            <Share2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={handleToggleWish}
            aria-label={isWishlisted ? `Remove ${product.name} from wishlist` : `Save ${product.name} to wishlist`}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full bg-white/95 backdrop-blur-sm text-[#0A0A0A] hover:text-[#EC4899] shadow-sm transition-colors cursor-pointer"
          >
            <Heart className={`w-4 h-4 ${isWishlisted ? 'fill-[#EC4899] text-[#EC4899]' : ''}`} />
          </button>
        </div>

        {/* Small Play Badge if Product Has Video */}
        {Boolean(product.videoUrl?.trim()) && (
          <span
            aria-label="Includes product video"
            className="absolute bottom-2.5 right-2.5 w-8 h-8 rounded-full bg-[#0A0A0A]/85 text-[#D4AF37] border border-[#D4AF37]/60 flex items-center justify-center shadow-sm pointer-events-none"
          >
            <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
          </span>
        )}
      </div>

      {/* Product Metadata */}
      <div className="p-4 flex-1 flex flex-col justify-between gap-3">
        <div>
          <div className="flex items-center justify-between gap-2 text-xs text-zinc-500 min-w-0">
            <span className="font-semibold text-[#EC4899] truncate">
              {getProductCategories(product).join(' · ')}
            </span>
            <span className="inline-flex items-center gap-1 text-[#0A0A0A] tabular-nums shrink-0">
              <Star className="w-3.5 h-3.5 fill-[#D4AF37] text-[#D4AF37]" />
              {displayRatingAvg.toFixed(1)}
              <span className="text-zinc-400">({displayReviewCount})</span>
            </span>
          </div>

          <h3 className="mt-1.5 text-sm sm:text-base font-semibold text-[#0A0A0A] line-clamp-2 leading-snug group-hover:text-[#EC4899] transition-colors">
            {product.name}
          </h3>
          <p className="mt-1 text-xs text-zinc-500 line-clamp-2 leading-relaxed">
            {richDescription}
          </p>

          {variants.length > 0 && (
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              {variants.slice(0, 5).map((v) => {
                const qty = getVariantTotalStock(v);
                const out = qty <= 0;
                return (
                  <span
                    key={v.id}
                    title={out ? `${v.name}: Sold Out` : `${v.name}: ${qty} left`}
                    className={`inline-flex items-center gap-1 text-[10px] font-medium px-1.5 py-0.5 rounded-md border ${
                      out
                        ? 'border-zinc-200 bg-zinc-50 text-zinc-400 line-through opacity-60'
                        : 'border-pink-100 bg-rose-50/50 text-zinc-700'
                    }`}
                  >
                    <span
                      className="w-2.5 h-2.5 rounded-full border border-zinc-300 shrink-0"
                      style={{ backgroundColor: v.hex || guessColorHex(v.name) }}
                    />
                    <span>{v.name}</span>
                  </span>
                );
              })}
              {variants.length > 5 && (
                <span className="text-[10px] font-semibold text-zinc-500">
                  +{variants.length - 5} more
                </span>
              )}
            </div>
          )}
        </div>

        <div className="pt-2 border-t border-[#D4AF37]/20 flex items-end justify-between gap-2">
          <div className="flex flex-col">
            <span className="text-base font-bold text-[#9A7210] tabular-nums">
              {formatNaira(product.price)}
            </span>
            {product.oldPrice > product.price && (
              <span className="text-xs text-zinc-400 line-through tabular-nums">
                {formatNaira(product.oldPrice)}
              </span>
            )}
          </div>

          <button
            type="button"
            disabled={isSoldOut}
            onClick={handleQuickAdd}
            className="min-h-[44px] px-3.5 rounded-xl bg-[#0A0A0A] text-white text-xs font-semibold hover:bg-[#D4AF37] hover:text-[#0A0A0A] disabled:bg-zinc-200 disabled:text-zinc-400 transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ShoppingBag className="w-3.5 h-3.5" />
            <span>{isSoldOut ? 'Sold Out' : needsColorChoice ? 'Select Color' : 'Add to Cart'}</span>
          </button>
        </div>

        {isAdmin && (
          <div
            onClick={(e) => e.stopPropagation()}
            className="pt-2 border-t border-pink-50 flex items-center justify-between gap-2"
          >
            {confirmingDelete ? (
              <>
                <button
                  type="button"
                  onClick={() => {
                    void deleteProduct(product.id);
                    setConfirmingDelete(false);
                  }}
                  className="flex-1 min-h-[36px] px-2.5 rounded-lg bg-rose-600 text-white text-xs font-semibold hover:bg-rose-700 cursor-pointer"
                >
                  Confirm Delete
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmingDelete(false)}
                  className="min-h-[36px] px-2.5 rounded-lg border border-zinc-200 text-xs font-semibold text-zinc-600 hover:bg-zinc-50 cursor-pointer"
                >
                  Cancel
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmingDelete(true)}
                className="w-full min-h-[36px] px-3 rounded-lg border border-rose-200 bg-rose-50/70 text-rose-700 text-xs font-semibold hover:bg-rose-100 inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Delete Product</span>
              </button>
            )}
          </div>
        )}
      </div>
    </article>
  );
};
