import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  ExternalLink,
  Heart,
  Maximize2,
  MessageCircle,
  Minus,
  Pause,
  Play,
  Plus,
  Send,
  Share2,
  ShieldCheck,
  ShoppingBag,
  Star,
  Trash2,
  Truck,
  Volume2,
  VolumeX,
  X,
  ZoomIn,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { BRAND_LOGO_URL } from '../types';
import { calcDiscountPercent, formatDateTime, formatNaira, getStockBadge } from '../utils/format';
import { getFullProductDescription, getReliableProductImage } from '../utils/productCopy';
import {
  copyShareUrlToClipboard,
  getProductSharePreviewUrl,
  isMobileShareDevice,
} from '../utils/share';
import { ParsedVideo, parseProductVideo } from '../utils/video';
import {
  findColorVariant,
  getColorVariants,
  getProductTotalStock,
  getVariantAvailableStock,
  getVariantEffectivePrice,
  getVariantTotalStock,
  guessColorHex,
  hasColorVariants,
} from '../utils/variants';
import { ProductCard } from './ProductCard';

export const ProductDetailView: React.FC = () => {
  const {
    products,
    selectedProductId,
    navigate,
    addToCart,
    cart,
    wishlistIds,
    toggleWishlist,
    reviews,
    submitReview,
    deleteReview,
    resendVerificationEmail,
    user,
    isAdmin,
    deleteProduct,
    settings,
    showToast,
  } = useStore();

  const product = useMemo(
    () => products.find((p) => p.id === selectedProductId) || products[0],
    [products, selectedProductId]
  );

  const usesVariants = product ? hasColorVariants(product) : false;
  const colorVariants = useMemo(() => (product ? getColorVariants(product) : []), [product]);
  const requiresColorSelection = Boolean(
    product && (usesVariants || product.colors.length > 1)
  );

  const [activeMediaIdx, setActiveMediaIdx] = useState(0);
  const [failedImages, setFailedImages] = useState<Record<number, boolean>>({});
  const [isGalleryInView, setIsGalleryInView] = useState(true);
  const [isVideoMuted, setIsVideoMuted] = useState(true);
  const [isVideoPlaying, setIsVideoPlaying] = useState(false);
  const [userPausedVideo, setUserPausedVideo] = useState(false);
  const [embedActivated, setEmbedActivated] = useState(false);
  const [sharePopupOpen, setSharePopupOpen] = useState(false);
  const [zoomed, setZoomed] = useState(false);
  const [zoomPos, setZoomPos] = useState({ x: 50, y: 50 });
  const touchStartXRef = useRef<number | null>(null);
  const galleryContainerRef = useRef<HTMLDivElement | null>(null);
  const videoElRef = useRef<HTMLVideoElement | null>(null);
  const shareMenuRef = useRef<HTMLDivElement | null>(null);
  const [selectedSize, setSelectedSize] = useState(product?.sizes[0] || 'Standard');
  const [selectedColor, setSelectedColor] = useState(
    product
      ? hasColorVariants(product) || product.colors.length > 1
        ? ''
        : product.colors[0] || ''
      : ''
  );
  const [colorError, setColorError] = useState<string | null>(null);
  const [quantity, setQuantity] = useState(1);
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);
  const [confirmDeleteReviewId, setConfirmDeleteReviewId] = useState<string | null>(null);
  const [resendingVerification, setResendingVerification] = useState(false);

  // Combine main gallery images + any color-specific photos into one swipeable gallery
  const galleryImages = useMemo(() => {
    if (!product) return [];
    const seen = new Set<string>();
    const list: string[] = [];
    const pushUnique = (url?: string) => {
      const clean = (url || '').trim();
      if (!clean || seen.has(clean)) return;
      seen.add(clean);
      list.push(clean);
    };
    product.images.forEach(pushUnique);
    colorVariants.forEach((v) => pushUnique(v.image));
    if (list.length === 0) {
      pushUnique(getReliableProductImage(product));
    }
    return list;
  }, [product, colorVariants]);

  const parsedVideo = useMemo(
    () => parseProductVideo(product?.videoUrl),
    [product?.videoUrl]
  );

  type GalleryMediaItem =
    | { kind: 'video'; video: ParsedVideo }
    | { kind: 'image'; url: string; imageIdx: number };

  const mediaItems = useMemo<GalleryMediaItem[]>(() => {
    const items: GalleryMediaItem[] = [];
    if (parsedVideo) {
      items.push({ kind: 'video', video: parsedVideo });
    }
    galleryImages.forEach((url, imageIdx) => {
      items.push({ kind: 'image', url, imageIdx });
    });
    return items;
  }, [parsedVideo, galleryImages]);

  // Sync defaults and scroll to top immediately when switching products (e.g. Related Products)
  useEffect(() => {
    if (product) {
      const mustChooseColor = hasColorVariants(product) || product.colors.length > 1;
      setSelectedSize(product.sizes[0] || 'Standard');
      setSelectedColor(mustChooseColor ? '' : product.colors[0] || '');
      setColorError(null);
      setQuantity(1);
      setActiveMediaIdx(0);
      setFailedImages({});
      setIsVideoMuted(true);
      setIsVideoPlaying(false);
      setUserPausedVideo(false);
      setEmbedActivated(false);
      setSharePopupOpen(false);
      setZoomed(false);
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  }, [product?.id]);

  // Observe gallery viewport visibility for muted autoplay on scroll
  useEffect(() => {
    const el = galleryContainerRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (entry) {
          setIsGalleryInView(entry.isIntersecting && entry.intersectionRatio >= 0.35);
        }
      },
      { threshold: [0, 0.35, 0.7] }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [product?.id]);

  // Autoplay muted MP4 video when visible on scroll; pause when scrolled away or viewing photo
  useEffect(() => {
    const active = mediaItems[activeMediaIdx];
    const videoEl = videoElRef.current;
    if (!active || active.kind !== 'video') {
      if (videoEl && !videoEl.paused) {
        videoEl.pause();
      }
      return;
    }
    if (active.video.kind === 'mp4' && videoEl) {
      if (isGalleryInView && !userPausedVideo) {
        const playPromise = videoEl.play();
        if (playPromise && typeof playPromise.catch === 'function') {
          playPromise.catch(() => {
            // Browser blocked autoplay; centered Play button handles manual tap
          });
        }
      } else if (!isGalleryInView && !videoEl.paused) {
        videoEl.pause();
      }
    } else if (active.video.kind !== 'mp4' && isGalleryInView && !embedActivated) {
      setEmbedActivated(true);
    }
  }, [mediaItems, activeMediaIdx, isGalleryInView, userPausedVideo, embedActivated]);

  // Close Share popup on outside click
  useEffect(() => {
    if (!sharePopupOpen) return;
    const handleOutside = (event: MouseEvent) => {
      if (shareMenuRef.current && !shareMenuRef.current.contains(event.target as Node)) {
        setSharePopupOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [sharePopupOpen]);

  const productReviews = useMemo(() => {
    if (!product) return [];
    const toMillis = (v: unknown) => {
      if (!v) return 0;
      if (typeof v === 'string') return Date.parse(v) || 0;
      if (
        typeof v === 'object' &&
        'toMillis' in v &&
        typeof (v as { toMillis: () => number }).toMillis === 'function'
      ) {
        return (v as { toMillis: () => number }).toMillis();
      }
      return 0;
    };
    return reviews
      .filter((r) => r.productId === product.id && r.status !== 'hidden')
      .sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt));
  }, [reviews, product]);

  const ratingBreakdown = useMemo(
    () =>
      [5, 4, 3, 2, 1].map((star) => {
        const count = productReviews.filter((r) => Math.round(r.rating) === star).length;
        const pct = productReviews.length > 0 ? Math.round((count / productReviews.length) * 100) : 0;
        return { star, count, pct };
      }),
    [productReviews]
  );

  const relatedProducts = useMemo(() => {
    if (!product) return [];
    return products
      .filter((p) => p.isVisible && p.id !== product.id && p.category === product.category)
      .slice(0, 4);
  }, [products, product]);

  if (!product) {
    return (
      <div className="max-w-lg mx-auto px-4 py-16 text-center space-y-4">
        <h2 className="font-display text-2xl font-semibold text-[#0A0A0A]">
          No product selected
        </h2>
        <p className="text-sm text-zinc-500">
          This product may have been removed or is no longer available.
        </p>
        <button
          type="button"
          onClick={() => navigate('shop')}
          className="min-h-[44px] px-6 rounded-xl bg-[#EC4899] text-white text-sm font-semibold hover:bg-[#D4AF37] hover:text-[#0A0A0A] transition-colors cursor-pointer"
        >
          Back to Boutique
        </button>
      </div>
    );
  }

  const isWishlisted = wishlistIds.includes(product.id);
  const totalProductStock = getProductTotalStock(product);
  const selectedVariant = selectedColor ? findColorVariant(product, selectedColor) : undefined;
  const activePrice = getVariantEffectivePrice(product, selectedColor);
  const discount = calcDiscountPercent(activePrice, product.oldPrice);

  const hasPerColorSizeStocks = Boolean(
    selectedVariant?.sizeStocks && selectedVariant.sizeStocks.length > 0
  );
  const availableStock = selectedColor
    ? getVariantAvailableStock(product, selectedColor, selectedSize)
    : totalProductStock;
  const stockInfo = getStockBadge(availableStock);

  const existingInCart = cart
    .filter((c) => {
      if (c.productId !== product.id) return false;
      if (!usesVariants) return true;
      const sameColor = c.color.trim().toLowerCase() === selectedColor.trim().toLowerCase();
      if (!sameColor) return false;
      if (hasPerColorSizeStocks) {
        return c.size.trim().toLowerCase() === selectedSize.trim().toLowerCase();
      }
      return true;
    })
    .reduce((sum, c) => sum + c.quantity, 0);

  const maxAddable = Math.max(0, availableStock - existingInCart);
  const isWholeProductSoldOut = totalProductStock <= 0;
  const isSelectedColorSoldOut = Boolean(selectedColor && usesVariants && availableStock <= 0);
  const isActionSoldOut = isWholeProductSoldOut || isSelectedColorSoldOut;

  const avgRating =
    productReviews.length > 0
      ? productReviews.reduce((acc, r) => acc + r.rating, 0) / productReviews.length
      : product.ratingAvg;
  const totalReviews =
    productReviews.length > 0 ? productReviews.length : product.reviewCount;

  const handleSelectColor = (colorName: string) => {
    const variant = findColorVariant(product, colorName);
    if (variant && getVariantTotalStock(variant) <= 0) {
      showToast(`${variant.name} is sold out.`, 'error');
      return;
    }
    setSelectedColor(colorName);
    setColorError(null);
    setQuantity(1);
    if (variant?.image) {
      const idx = mediaItems.findIndex((m) => m.kind === 'image' && m.url === variant.image);
      if (idx >= 0) {
        setZoomed(false);
        setActiveMediaIdx(idx);
      }
    }
    if (variant?.sizeStocks && variant.sizeStocks.length > 0) {
      const currentSizeMatch = variant.sizeStocks.find(
        (s) => s.size.trim().toLowerCase() === selectedSize.trim().toLowerCase()
      );
      if (!currentSizeMatch || currentSizeMatch.stock <= 0) {
        const firstAvailable = variant.sizeStocks.find((s) => s.stock > 0);
        if (firstAvailable) {
          setSelectedSize(firstAvailable.size);
        }
      }
    }
  };

  const handleIncreaseQty = () => {
    if (requiresColorSelection && !selectedColor.trim()) {
      setColorError('Please select a color');
      showToast('Please select a color', 'error');
      return;
    }
    if (quantity >= maxAddable) {
      const colorLabel = selectedColor ? ` ${selectedColor}` : '';
      showToast(`Only ${availableStock}${colorLabel} left`, 'error');
      return;
    }
    setQuantity((q) => q + 1);
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!zoomed) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * 100;
    const y = ((e.clientY - rect.top) / rect.height) * 100;
    setZoomPos({ x, y });
  };

  const validateBeforeAdd = (): boolean => {
    if (isActionSoldOut) return false;
    if (requiresColorSelection && !selectedColor.trim()) {
      setColorError('Please select a color');
      showToast('Please select a color', 'error');
      return false;
    }
    if (quantity > maxAddable) {
      const colorLabel = selectedColor ? ` ${selectedColor}` : '';
      showToast(`Only ${availableStock}${colorLabel} left`, 'error');
      return false;
    }
    return true;
  };

  const handleAddToCartClick = async () => {
    if (!validateBeforeAdd()) return;
    await addToCart(product, selectedSize, selectedColor || product.colors[0] || 'Standard', quantity);
  };

  const handleBuyNow = async () => {
    if (!validateBeforeAdd()) return;
    await addToCart(product, selectedSize, selectedColor || product.colors[0] || 'Standard', quantity);
    navigate('checkout');
  };

  const shareLink = getProductSharePreviewUrl(product.id);

  const copyShareLink = async () => {
    const ok = await copyShareUrlToClipboard(shareLink);
    if (ok) {
      showToast('Link copied', 'success');
    } else {
      showToast('Could not copy link', 'error');
    }
  };

  const handleShareClick = async () => {
    setSharePopupOpen((prev) => !prev);

    if (isMobileShareDevice() && typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({ url: shareLink });
      } catch {
        // User cancelled native share sheet or browser fell back to popup
      }
      return;
    }

    await copyShareLink();
  };

  const togglePlayPauseVideo = () => {
    const el = videoElRef.current;
    if (!el) return;
    if (el.paused) {
      setUserPausedVideo(false);
      void el.play().catch(() => {});
    } else {
      setUserPausedVideo(true);
      el.pause();
    }
  };

  const toggleUnmuteVideo = () => {
    const el = videoElRef.current;
    const nextMuted = !isVideoMuted;
    setIsVideoMuted(nextMuted);
    if (el) {
      el.muted = nextMuted;
      if (!nextMuted && el.paused) {
        setUserPausedVideo(false);
        void el.play().catch(() => {});
      }
    }
  };

  const enterVideoFullscreen = () => {
    const el = videoElRef.current as
      | (HTMLVideoElement & { webkitEnterFullscreen?: () => void })
      | null;
    if (!el) return;
    if (typeof el.requestFullscreen === 'function') {
      void el.requestFullscreen().catch(() => {});
    } else if (typeof el.webkitEnterFullscreen === 'function') {
      el.webkitEnterFullscreen();
    }
  };

  const handlePostReview = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = reviewComment.trim();
    if (clean.length < 2) {
      showToast('Please write a short comment before posting your review.', 'error');
      return;
    }
    setSubmittingReview(true);
    try {
      await submitReview(product.id, reviewRating, clean);
      setReviewComment('');
      setReviewRating(5);
    } finally {
      setSubmittingReview(false);
    }
  };

  const ratingLabels: Record<number, string> = {
    1: 'Poor',
    2: 'Fair',
    3: 'Good',
    4: 'Very Good',
    5: 'Excellent',
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-10 pb-24 md:pb-16">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
        <button
          type="button"
          onClick={() => navigate('shop')}
          className="inline-flex items-center gap-2 text-xs sm:text-sm font-medium text-zinc-600 hover:text-pink-600 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Boutique
        </button>

        {isAdmin && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => navigate('admin')}
              className="min-h-[40px] px-3.5 rounded-xl bg-[#0A0A0A] text-[#D4AF37] text-xs font-semibold hover:bg-zinc-800 cursor-pointer"
            >
              Manage in Admin
            </button>
            {confirmingDelete ? (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={async () => {
                    await deleteProduct(product.id);
                    setConfirmingDelete(false);
                    navigate('shop');
                  }}
                  className="min-h-[40px] px-3.5 rounded-xl bg-rose-600 text-white text-xs font-semibold hover:bg-rose-700 cursor-pointer"
                >
                  Confirm Delete
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmingDelete(false)}
                  className="min-h-[40px] px-3 rounded-xl border border-zinc-200 text-xs font-semibold text-zinc-600 cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmingDelete(true)}
                className="min-h-[40px] px-3.5 rounded-xl border border-rose-200 bg-rose-50 text-rose-700 text-xs font-semibold hover:bg-rose-100 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
                <span>Delete Product</span>
              </button>
            )}
          </div>
        )}
      </div>

      {/* Main Split Gallery + Purchase Module */}
      <div className="grid lg:grid-cols-12 gap-8 lg:gap-12 items-start">
        {/* Left: Video-First + Multi-Image Swipeable Gallery with Zoom */}
        <div className="lg:col-span-7 space-y-3 lg:sticky lg:top-24">
          {(() => {
            const safeIdx = activeMediaIdx < mediaItems.length ? activeMediaIdx : 0;
            const activeItem = mediaItems[safeIdx];
            const isVideoSlide = activeItem?.kind === 'video';
            const activeImageIdx = activeItem?.kind === 'image' ? activeItem.imageIdx : 0;

            return (
              <div
                ref={galleryContainerRef}
                onMouseMove={handleMouseMove}
                onMouseLeave={() => setZoomed(false)}
                onTouchStart={(e) => {
                  touchStartXRef.current = e.touches[0]?.clientX ?? null;
                }}
                onTouchEnd={(e) => {
                  if (touchStartXRef.current === null || mediaItems.length <= 1) return;
                  const endX = e.changedTouches[0]?.clientX ?? touchStartXRef.current;
                  const delta = endX - touchStartXRef.current;
                  touchStartXRef.current = null;
                  if (Math.abs(delta) > 40) {
                    setZoomed(false);
                    setActiveMediaIdx((prev) =>
                      delta < 0
                        ? (prev + 1) % mediaItems.length
                        : (prev - 1 + mediaItems.length) % mediaItems.length
                    );
                  }
                }}
                onClick={() => {
                  if (!isVideoSlide && !failedImages[activeImageIdx]) {
                    setZoomed((z) => !z);
                  }
                }}
                className={`relative aspect-[4/3] rounded-3xl overflow-hidden bg-rose-50/50 border border-pink-100 select-none ${
                  isVideoSlide ? 'bg-black cursor-pointer' : 'cursor-zoom-in'
                }`}
              >
                {isVideoSlide && activeItem.kind === 'video' ? (
                  activeItem.video.kind === 'mp4' ? (
                    <div className="relative w-full h-full bg-black">
                      <video
                        ref={videoElRef}
                        src={activeItem.video.src}
                        poster={galleryImages[0] || undefined}
                        muted={isVideoMuted}
                        playsInline
                        loop
                        preload="metadata"
                        onPlay={() => setIsVideoPlaying(true)}
                        onPause={() => setIsVideoPlaying(false)}
                        onClick={(e) => {
                          e.stopPropagation();
                          if (!isVideoPlaying) {
                            togglePlayPauseVideo();
                          } else if (isVideoMuted) {
                            toggleUnmuteVideo();
                          } else {
                            togglePlayPauseVideo();
                          }
                        }}
                        className="w-full h-full object-contain bg-black"
                      />

                      {!isVideoPlaying && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            togglePlayPauseVideo();
                          }}
                          aria-label="Play product video"
                          className="absolute inset-0 m-auto w-16 h-16 rounded-full bg-[#0A0A0A]/80 text-white border-2 border-[#D4AF37] flex items-center justify-center shadow-lg hover:bg-[#EC4899] transition-colors cursor-pointer"
                        >
                          <Play className="w-7 h-7 fill-current ml-1" />
                        </button>
                      )}

                      <div className="absolute bottom-3 right-3 flex items-center gap-2">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            togglePlayPauseVideo();
                          }}
                          aria-label={isVideoPlaying ? 'Pause video' : 'Play video'}
                          className="min-h-[38px] min-w-[38px] px-2.5 rounded-xl bg-black/75 backdrop-blur-sm text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 border border-white/20 hover:bg-black cursor-pointer"
                        >
                          {isVideoPlaying ? (
                            <Pause className="w-3.5 h-3.5" />
                          ) : (
                            <Play className="w-3.5 h-3.5 fill-current" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleUnmuteVideo();
                          }}
                          aria-label={isVideoMuted ? 'Unmute video' : 'Mute video'}
                          className="min-h-[38px] px-3 rounded-xl bg-black/75 backdrop-blur-sm text-white text-xs font-semibold inline-flex items-center gap-1.5 border border-white/20 hover:bg-black cursor-pointer"
                        >
                          {isVideoMuted ? (
                            <>
                              <VolumeX className="w-3.5 h-3.5 text-[#D4AF37]" />
                              <span>Tap to Unmute</span>
                            </>
                          ) : (
                            <>
                              <Volume2 className="w-3.5 h-3.5 text-[#EC4899]" />
                              <span>Sound On</span>
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            enterVideoFullscreen();
                          }}
                          aria-label="Fullscreen video"
                          className="min-h-[38px] min-w-[38px] rounded-xl bg-black/75 backdrop-blur-sm text-white inline-flex items-center justify-center border border-white/20 hover:bg-black cursor-pointer"
                        >
                          <Maximize2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ) : activeItem.video.kind === 'external' ? (
                    <div className="relative w-full h-full bg-[#0A0A0A] flex flex-col items-center justify-center p-6 text-center gap-4">
                      {galleryImages[0] && (
                        <img
                          src={galleryImages[0]}
                          alt={product.name}
                          referrerPolicy="no-referrer"
                          className="absolute inset-0 w-full h-full object-cover opacity-35"
                        />
                      )}
                      <div className="relative z-10 flex flex-col items-center gap-3">
                        <a
                          href={activeItem.video.originalUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={(e) => e.stopPropagation()}
                          className="w-16 h-16 rounded-full bg-[#EC4899] text-white border-2 border-[#D4AF37] flex items-center justify-center shadow-lg hover:scale-105 transition-transform"
                        >
                          <Play className="w-7 h-7 fill-current ml-1" />
                        </a>
                        <a
                          href={activeItem.video.originalUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={(e) => e.stopPropagation()}
                          className="px-4 py-2 rounded-xl bg-black/80 text-white text-xs font-semibold border border-[#D4AF37]/60 inline-flex items-center gap-1.5"
                        >
                          <span>Watch on {activeItem.video.platform}</span>
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      </div>
                    </div>
                  ) : (
                    <div className="relative w-full h-full bg-black">
                      {embedActivated ? (
                        <iframe
                          src={activeItem.video.embedUrl}
                          title={`${product.name} video`}
                          allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
                          allowFullScreen
                          className="w-full h-full border-0"
                        />
                      ) : (
                        <div className="relative w-full h-full flex items-center justify-center">
                          {galleryImages[0] && (
                            <img
                              src={galleryImages[0]}
                              alt={product.name}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover opacity-60"
                            />
                          )}
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setEmbedActivated(true);
                            }}
                            aria-label="Play product video"
                            className="absolute w-16 h-16 rounded-full bg-[#0A0A0A]/85 text-white border-2 border-[#D4AF37] flex items-center justify-center shadow-lg hover:bg-[#EC4899] transition-colors cursor-pointer"
                          >
                            <Play className="w-7 h-7 fill-current ml-1" />
                          </button>
                        </div>
                      )}
                      <a
                        href={activeItem.video.originalUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={(e) => e.stopPropagation()}
                        className="absolute bottom-3 right-3 min-h-[36px] px-3 rounded-xl bg-black/75 backdrop-blur-sm text-white text-xs font-semibold inline-flex items-center gap-1.5 border border-white/20"
                      >
                        <ExternalLink className="w-3.5 h-3.5 text-[#D4AF37]" />
                        <span>Open Video</span>
                      </a>
                    </div>
                  )
                ) : activeItem?.kind === 'image' && !failedImages[activeImageIdx] && activeItem.url ? (
                  <img
                    src={activeItem.url}
                    alt={`${product.name} view ${activeImageIdx + 1}`}
                    referrerPolicy="no-referrer"
                    onError={() =>
                      setFailedImages((prev) => ({ ...prev, [activeImageIdx]: true }))
                    }
                    style={
                      zoomed
                        ? { transform: 'scale(1.85)', transformOrigin: `${zoomPos.x}% ${zoomPos.y}%` }
                        : undefined
                    }
                    className="w-full h-full object-cover transition-transform duration-200"
                  />
                ) : (
                  <div className="w-full h-full bg-[#0A0A0A] flex flex-col items-center justify-center p-6 text-center">
                    <img
                      src={BRAND_LOGO_URL}
                      alt={product.name}
                      referrerPolicy="no-referrer"
                      className="w-24 h-24 rounded-full object-contain ring-2 ring-[#D4AF37] mb-3"
                    />
                    <span className="text-sm font-semibold text-[#D4AF37] max-w-xs line-clamp-2">
                      {product.name}
                    </span>
                  </div>
                )}

                {mediaItems.length > 1 && (
                  <>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setZoomed(false);
                        setActiveMediaIdx(
                          (prev) => (prev - 1 + mediaItems.length) % mediaItems.length
                        );
                      }}
                      aria-label="Previous media"
                      className="absolute left-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-white/90 text-[#0A0A0A] hover:bg-[#D4AF37] flex items-center justify-center shadow-sm cursor-pointer z-10"
                    >
                      <ChevronLeft className="w-5 h-5" />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setZoomed(false);
                        setActiveMediaIdx((prev) => (prev + 1) % mediaItems.length);
                      }}
                      aria-label="Next media"
                      className="absolute right-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-white/90 text-[#0A0A0A] hover:bg-[#D4AF37] flex items-center justify-center shadow-sm cursor-pointer z-10"
                    >
                      <ChevronRight className="w-5 h-5" />
                    </button>
                  </>
                )}

                {!isVideoSlide && !failedImages[activeImageIdx] && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setZoomed((z) => !z);
                    }}
                    className="absolute bottom-3 right-3 min-h-[40px] px-3 rounded-xl bg-white/90 backdrop-blur-sm text-xs font-medium text-zinc-800 inline-flex items-center gap-1.5 shadow-sm cursor-pointer"
                  >
                    <ZoomIn className="w-4 h-4 text-pink-500" />
                    <span>{zoomed ? 'Reset Zoom' : 'Tap to Zoom'}</span>
                  </button>
                )}
              </div>
            );
          })()}

          {/* Thumbnails (Video FIRST when present, followed by images) */}
          <div className="flex items-center gap-3 overflow-x-auto pb-1">
            {mediaItems.map((item, idx) => {
              const isSelected = activeMediaIdx === idx;
              if (item.kind === 'video') {
                return (
                  <button
                    key="media-video-thumb"
                    type="button"
                    onClick={() => {
                      setZoomed(false);
                      setActiveMediaIdx(idx);
                    }}
                    className={`relative w-20 h-16 rounded-xl overflow-hidden border-2 shrink-0 flex flex-col items-center justify-center bg-[#0A0A0A] text-white cursor-pointer ${
                      isSelected
                        ? 'border-pink-500 shadow-sm'
                        : 'border-pink-100 opacity-85 hover:opacity-100'
                    }`}
                  >
                    {galleryImages[0] && (
                      <img
                        src={galleryImages[0]}
                        alt={`${product.name} video`}
                        referrerPolicy="no-referrer"
                        className="absolute inset-0 w-full h-full object-cover opacity-45"
                      />
                    )}
                    <div className="relative z-10 flex flex-col items-center gap-0.5 text-[11px] font-semibold">
                      <Play className="w-4 h-4 text-[#D4AF37] fill-current" />
                      <span>Video</span>
                    </div>
                  </button>
                );
              }

              return (
                <button
                  key={`${item.url}-${item.imageIdx}`}
                  type="button"
                  onClick={() => {
                    setZoomed(false);
                    setActiveMediaIdx(idx);
                  }}
                  className={`w-20 h-16 rounded-xl overflow-hidden border-2 shrink-0 transition-all cursor-pointer ${
                    isSelected
                      ? 'border-pink-500 shadow-sm'
                      : 'border-pink-100 opacity-75 hover:opacity-100'
                  }`}
                >
                  {!failedImages[item.imageIdx] && item.url ? (
                    <img
                      src={item.url}
                      alt={`${product.name} thumbnail ${item.imageIdx + 1}`}
                      referrerPolicy="no-referrer"
                      onError={() =>
                        setFailedImages((prev) => ({ ...prev, [item.imageIdx]: true }))
                      }
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full bg-[#0A0A0A] flex items-center justify-center">
                      <img
                        src={BRAND_LOGO_URL}
                        alt={product.name}
                        className="w-8 h-8 rounded-full object-contain"
                      />
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Right: Contiguous Purchase Module */}
        <div className="lg:col-span-5 space-y-6 bg-white rounded-3xl border border-pink-100 p-6 sm:p-8">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-500">
              <span className="font-semibold text-pink-600">{product.category}</span>
              <span aria-hidden="true">·</span>
              <span
                className={`font-semibold ${
                  stockInfo.tone === 'emerald'
                    ? 'text-emerald-700'
                    : stockInfo.tone === 'amber'
                    ? 'text-amber-700'
                    : 'text-rose-700'
                }`}
              >
                {selectedColor && usesVariants
                  ? availableStock <= 0
                    ? `${selectedColor} Sold Out`
                    : `${availableStock} ${selectedColor} left`
                  : stockInfo.label}
              </span>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1 text-zinc-700 tabular-nums">
                <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                {avgRating.toFixed(1)} ({totalReviews} reviews)
              </span>
            </div>

            <h1 className="mt-2 font-display text-2xl sm:text-3xl font-semibold text-zinc-950 leading-tight">
              {product.name}
            </h1>

            <div className="mt-4 flex items-baseline gap-3">
              <span className="text-2xl sm:text-3xl font-bold text-[#9A7210] tabular-nums">
                {formatNaira(activePrice)}
              </span>
              {product.oldPrice > activePrice && (
                <>
                  <span className="text-base text-zinc-400 line-through tabular-nums">
                    {formatNaira(product.oldPrice)}
                  </span>
                  <span className="text-xs font-semibold text-[#EC4899] tabular-nums">
                    Save {discount}%
                  </span>
                </>
              )}
            </div>
          </div>

          <hr className="border-[#D4AF37]/30" />

          {/* Color Selector (Swatches + Live Stock Per Color) */}
          <div>
            <div className="flex items-center justify-between text-xs mb-2.5">
              <span className="font-semibold text-[#0A0A0A]">
                Select Color {requiresColorSelection ? '*' : ''}
              </span>
              <span className={selectedColor ? 'font-bold text-[#EC4899]' : 'text-zinc-500'}>
                {selectedColor || 'Choose a color'}
              </span>
            </div>

            {usesVariants ? (
              <div className="flex flex-wrap gap-2">
                {colorVariants.map((variant) => {
                  const qty = getVariantTotalStock(variant);
                  const out = qty <= 0;
                  const active =
                    selectedColor.trim().toLowerCase() === variant.name.trim().toLowerCase();
                  return (
                    <button
                      key={variant.id}
                      type="button"
                      disabled={out}
                      onClick={() => handleSelectColor(variant.name)}
                      className={`min-h-[44px] px-3.5 py-2 rounded-xl border-2 inline-flex items-center gap-2 transition-all ${
                        out
                          ? 'opacity-50 grayscale border-zinc-200 bg-zinc-50 cursor-not-allowed'
                          : active
                          ? 'border-[#EC4899] bg-[#FFF1F2] shadow-sm cursor-pointer'
                          : 'border-pink-100 bg-white hover:border-[#D4AF37] cursor-pointer'
                      }`}
                    >
                      <span
                        className={`relative w-6 h-6 rounded-full border flex items-center justify-center overflow-hidden shrink-0 ${
                          active ? 'border-[#0A0A0A] ring-2 ring-[#EC4899]/40' : 'border-zinc-300'
                        }`}
                        style={
                          variant.swatchImage
                            ? undefined
                            : { backgroundColor: variant.hex || guessColorHex(variant.name) }
                        }
                      >
                        {variant.swatchImage && (
                          <img
                            src={variant.swatchImage}
                            alt={variant.name}
                            className="w-full h-full object-cover"
                          />
                        )}
                        {active && (
                          <span className="absolute inset-0 bg-black/25 flex items-center justify-center">
                            <Check className="w-3.5 h-3.5 text-white drop-shadow" />
                          </span>
                        )}
                      </span>
                      <span className="text-xs font-bold text-[#0A0A0A] tabular-nums">
                        {variant.name}{' '}
                        <span
                          className={
                            out
                              ? 'text-rose-600 font-bold'
                              : qty <= 2
                              ? 'text-orange-600 font-bold'
                              : 'text-zinc-500 font-semibold'
                          }
                        >
                          {out ? '(Sold Out)' : `(${qty} left)`}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="flex flex-wrap gap-2">
                {product.colors.map((color) => {
                  const out = totalProductStock <= 0;
                  const active = !out && selectedColor === color;
                  return (
                    <button
                      key={color}
                      type="button"
                      disabled={out}
                      onClick={() => handleSelectColor(color)}
                      className={`min-h-[44px] px-3.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-2 transition-colors tabular-nums ${
                        out
                          ? 'opacity-50 grayscale border-zinc-200 bg-zinc-50 text-zinc-500 cursor-not-allowed'
                          : active
                          ? 'bg-[#EC4899] border-[#EC4899] text-white cursor-pointer'
                          : 'bg-[#FFF1F2]/60 border-pink-100 text-[#0A0A0A] hover:border-[#D4AF37] cursor-pointer'
                      }`}
                    >
                      <span
                        className="w-4 h-4 rounded-full border border-white/60 shadow-xs shrink-0"
                        style={{ backgroundColor: guessColorHex(color) }}
                      />
                      <span>
                        {color} {out ? '(Sold Out)' : `(${totalProductStock} left)`}
                      </span>
                      {active && <Check className="w-3.5 h-3.5" />}
                    </button>
                  );
                })}
              </div>
            )}

            {colorError && (
              <p role="alert" className="mt-2 text-xs font-bold text-rose-600">
                {colorError}
              </p>
            )}

            {usesVariants && selectedColor && availableStock > 0 && availableStock <= 5 && (
              <p className="mt-2.5 text-xs font-bold text-orange-700 bg-orange-50 border border-orange-200 rounded-xl px-3 py-2">
                Only {availableStock} {selectedColor} left - Hurry!
              </p>
            )}
          </div>

          {/* Size Selector */}
          <div>
            <div className="flex items-center justify-between text-xs mb-2.5">
              <span className="font-semibold text-[#0A0A0A]">Select Size</span>
              <span className="text-zinc-500">{selectedSize}</span>
            </div>
            <div className="flex flex-wrap gap-2">
              {hasPerColorSizeStocks && selectedVariant?.sizeStocks
                ? selectedVariant.sizeStocks.map((sz) => {
                    const szOut = sz.stock <= 0;
                    const active = selectedSize.trim().toLowerCase() === sz.size.trim().toLowerCase();
                    return (
                      <button
                        key={sz.size}
                        type="button"
                        disabled={szOut}
                        onClick={() => {
                          setSelectedSize(sz.size);
                          setQuantity(1);
                        }}
                        className={`min-h-[44px] min-w-[52px] px-3.5 rounded-xl border text-xs font-semibold transition-colors ${
                          szOut
                            ? 'bg-zinc-50 border-zinc-200 text-zinc-400 line-through cursor-not-allowed'
                            : active
                            ? 'bg-[#0A0A0A] border-[#D4AF37] text-[#D4AF37] cursor-pointer'
                            : 'bg-white border-pink-200 text-[#0A0A0A] hover:border-[#D4AF37] cursor-pointer'
                        }`}
                      >
                        {sz.size} ({sz.stock})
                      </button>
                    );
                  })
                : product.sizes.map((size) => (
                    <button
                      key={size}
                      type="button"
                      onClick={() => setSelectedSize(size)}
                      className={`min-h-[44px] min-w-[48px] px-4 rounded-xl border text-xs font-semibold transition-colors cursor-pointer ${
                        selectedSize === size
                          ? 'bg-[#0A0A0A] border-[#D4AF37] text-[#D4AF37]'
                          : 'bg-white border-pink-200 text-[#0A0A0A] hover:border-[#D4AF37]'
                      }`}
                    >
                      {size}
                    </button>
                  ))}
            </div>
          </div>

          {/* Quantity & Actions */}
          <div className="space-y-3 pt-2">
            <div className="flex items-center gap-2.5 sm:gap-3">
              <div className="flex items-center border border-[#D4AF37]/40 rounded-xl bg-white h-12">
                <button
                  type="button"
                  onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                  className="w-11 h-full flex items-center justify-center text-zinc-700 hover:text-[#EC4899] cursor-pointer"
                  aria-label="Decrease quantity"
                >
                  <Minus className="w-4 h-4" />
                </button>
                <span className="w-10 text-center text-sm font-semibold tabular-nums">{quantity}</span>
                <button
                  type="button"
                  onClick={handleIncreaseQty}
                  className="w-11 h-full flex items-center justify-center text-zinc-700 hover:text-[#EC4899] cursor-pointer"
                  aria-label="Increase quantity"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>

              <button
                type="button"
                disabled={isActionSoldOut}
                onClick={() => void handleAddToCartClick()}
                className="flex-1 h-12 rounded-xl bg-[#EC4899] text-white text-sm font-semibold hover:bg-[#D4AF37] hover:text-[#0A0A0A] disabled:bg-zinc-200 disabled:text-zinc-400 transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <ShoppingBag className="w-4 h-4" />
                <span>{isActionSoldOut ? 'Sold Out' : 'Add to Cart'}</span>
              </button>

              <button
                type="button"
                onClick={() => void toggleWishlist(product.id)}
                aria-label="Toggle wishlist"
                className="w-12 h-12 rounded-xl border border-[#D4AF37]/40 flex items-center justify-center text-[#0A0A0A] hover:border-[#EC4899] hover:text-[#EC4899] transition-colors cursor-pointer shrink-0"
              >
                <Heart className={`w-5 h-5 ${isWishlisted ? 'fill-[#EC4899] text-[#EC4899]' : ''}`} />
              </button>
            </div>

            <div ref={shareMenuRef} className="relative flex items-center gap-2.5 sm:gap-3">
              {!isActionSoldOut && (
                <button
                  type="button"
                  onClick={() => void handleBuyNow()}
                  className="flex-1 h-12 rounded-xl bg-[#0A0A0A] text-[#D4AF37] border border-[#D4AF37]/50 text-sm font-semibold hover:bg-[#D4AF37] hover:text-[#0A0A0A] transition-colors cursor-pointer"
                >
                  Buy Now — Instant Checkout
                </button>
              )}

              <button
                type="button"
                onClick={() => void handleShareClick()}
                aria-expanded={sharePopupOpen}
                aria-label={`Share ${product.name}`}
                className={`${
                  isActionSoldOut ? 'w-full' : 'px-4 shrink-0'
                } h-12 rounded-xl border border-[#D4AF37]/50 bg-white text-[#0A0A0A] text-sm font-semibold hover:border-[#EC4899] hover:text-[#EC4899] transition-colors inline-flex items-center justify-center gap-2 cursor-pointer`}
              >
                <Share2 className="w-4 h-4" />
                <span>Share</span>
              </button>

              {sharePopupOpen && (
                <div
                  role="dialog"
                  aria-label="Share product options"
                  className="absolute right-0 bottom-14 z-30 w-64 rounded-2xl bg-white border border-pink-200 shadow-xl p-3 space-y-2"
                >
                  <div className="flex items-center justify-between pb-1.5 border-b border-pink-100">
                    <span className="text-xs font-bold text-zinc-900">Share Product</span>
                    <button
                      type="button"
                      onClick={() => setSharePopupOpen(false)}
                      aria-label="Close share popup"
                      className="p-1 rounded-lg text-zinc-400 hover:text-zinc-700 cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  <a
                    href={`https://wa.me/?text=${encodeURIComponent(shareLink)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => setSharePopupOpen(false)}
                    className="w-full min-h-[42px] px-3 rounded-xl bg-emerald-50 text-emerald-800 border border-emerald-200 text-xs font-semibold hover:bg-emerald-100 inline-flex items-center gap-2.5"
                  >
                    <MessageCircle className="w-4 h-4 shrink-0" />
                    <span>Share on WhatsApp</span>
                  </a>

                  <a
                    href={`https://t.me/share/url?url=${encodeURIComponent(shareLink)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => setSharePopupOpen(false)}
                    className="w-full min-h-[42px] px-3 rounded-xl bg-sky-50 text-sky-800 border border-sky-200 text-xs font-semibold hover:bg-sky-100 inline-flex items-center gap-2.5"
                  >
                    <Send className="w-4 h-4 shrink-0" />
                    <span>Share on Telegram</span>
                  </a>

                  <button
                    type="button"
                    onClick={() => {
                      void copyShareLink();
                      setSharePopupOpen(false);
                    }}
                    className="w-full min-h-[42px] px-3 rounded-xl bg-rose-50 text-[#EC4899] border border-pink-200 text-xs font-semibold hover:bg-pink-100 inline-flex items-center gap-2.5 cursor-pointer"
                  >
                    <Copy className="w-4 h-4 shrink-0" />
                    <span>Copy Link</span>
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Description & Delivery Highlights */}
          <div className="pt-2 space-y-4 border-t border-pink-100">
            <div>
              <h2 className="text-sm font-semibold text-zinc-900 mb-1.5">Product Details</h2>
              <p className="text-sm text-zinc-600 leading-relaxed">
                {getFullProductDescription(product)}
              </p>
            </div>

            <div className="rounded-2xl bg-rose-50/70 p-4 space-y-2.5 text-xs text-zinc-700">
              <div className="flex items-center gap-2.5">
                <Truck className="w-4 h-4 text-pink-600 shrink-0" />
                <span>
                  Free delivery on orders above <strong>{formatNaira(settings.freeDeliveryThreshold)}</strong> ·
                  Lagos {formatNaira(settings.lagosDeliveryFee)} · Interstate {formatNaira(settings.interstateDeliveryFee)}
                </span>
              </div>
              <div className="flex items-center gap-2.5">
                <ShieldCheck className="w-4 h-4 text-amber-500 shrink-0" />
                <span>Bank Transfer Only (Receipt Upload) · 7-day easy exchange</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Reviews Section */}
      <section className="mt-14 pt-10 border-t border-pink-100 grid lg:grid-cols-12 gap-8">
        <div className="lg:col-span-5 space-y-5">
          <div>
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-2xl font-semibold text-zinc-900">Customer Reviews</h2>
              {isAdmin && (
                <button
                  type="button"
                  onClick={() => navigate('admin')}
                  className="text-xs font-semibold text-pink-600 hover:text-pink-700 cursor-pointer"
                >
                  Moderate in Admin
                </button>
              )}
            </div>
            <div className="flex items-center gap-3 mt-2">
              <span className="text-3xl font-bold text-zinc-950 tabular-nums">
                {avgRating.toFixed(1)}
              </span>
              <div>
                <div className="flex items-center gap-0.5">
                  {[1, 2, 3, 4, 5].map((s) => (
                    <Star
                      key={s}
                      className={`w-4 h-4 ${
                        s <= Math.round(avgRating) ? 'fill-amber-400 text-amber-400' : 'text-zinc-200'
                      }`}
                    />
                  ))}
                </div>
                <p className="text-xs text-zinc-500 mt-0.5 tabular-nums">
                  Based on {totalReviews} {totalReviews === 1 ? 'review' : 'reviews'}
                </p>
              </div>
            </div>

            {productReviews.length > 0 && (
              <div className="mt-4 space-y-1.5">
                {ratingBreakdown.map((row) => (
                  <div key={row.star} className="flex items-center gap-2 text-xs">
                    <span className="w-7 text-zinc-600 font-medium tabular-nums">{row.star}★</span>
                    <div className="flex-1 h-2 rounded-full bg-rose-100 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-amber-400 transition-all"
                        style={{ width: `${row.pct}%` }}
                      />
                    </div>
                    <span className="w-7 text-right text-zinc-500 tabular-nums">{row.count}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <form onSubmit={handlePostReview} className="bg-rose-50/50 border border-pink-100 rounded-2xl p-5 space-y-4">
            <h3 className="text-sm font-semibold text-zinc-900">Leave a Verified Review</h3>
            {!user ? (
              <div className="text-xs text-zinc-600 space-y-3">
                <p>Sign in with a verified House of Omotuns account to rate and review this item.</p>
                <button
                  type="button"
                  onClick={() => navigate('account')}
                  className="px-4 py-2.5 rounded-xl bg-pink-500 text-white text-xs font-semibold hover:bg-pink-600 cursor-pointer"
                >
                  Sign In to Review
                </button>
              </div>
            ) : !user.emailVerified ? (
              <div className="text-xs text-zinc-700 space-y-3">
                <p>
                  Your account ({user.email}) must be email-verified before you can post a customer review.
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={resendingVerification}
                    onClick={async () => {
                      setResendingVerification(true);
                      try {
                        await resendVerificationEmail();
                      } finally {
                        setResendingVerification(false);
                      }
                    }}
                    className="px-3.5 py-2 rounded-xl bg-pink-500 text-white text-xs font-semibold hover:bg-pink-600 cursor-pointer disabled:opacity-50"
                  >
                    {resendingVerification ? 'Sending...' : 'Resend Verification Email'}
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate('account')}
                    className="px-3.5 py-2 rounded-xl border border-pink-200 bg-white text-zinc-800 text-xs font-semibold hover:bg-rose-50 cursor-pointer"
                  >
                    Go to Account
                  </button>
                </div>
              </div>
            ) : (
              <>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1">
                    {[1, 2, 3, 4, 5].map((star) => (
                      <button
                        key={star}
                        type="button"
                        onClick={() => setReviewRating(star)}
                        className="min-h-[40px] min-w-[36px] flex items-center justify-center cursor-pointer"
                        aria-label={`Rate ${star} stars`}
                      >
                        <Star
                          className={`w-5 h-5 ${
                            star <= reviewRating ? 'fill-amber-400 text-amber-400' : 'text-zinc-300'
                          }`}
                        />
                      </button>
                    ))}
                  </div>
                  <span className="text-xs font-semibold text-amber-700">
                    {reviewRating}/5 · {ratingLabels[reviewRating]}
                  </span>
                </div>
                <div>
                  <textarea
                    value={reviewComment}
                    onChange={(e) => setReviewComment(e.target.value)}
                    rows={3}
                    required
                    minLength={2}
                    maxLength={1000}
                    placeholder="Share how it fits, fabric quality, and delivery experience..."
                    className="w-full rounded-xl border border-pink-200 bg-white p-3 text-sm text-zinc-900 focus:outline-none focus:border-pink-500"
                  />
                  <div className="flex justify-between text-[11px] text-zinc-400 mt-1">
                    <span>Verified account required</span>
                    <span className="tabular-nums">{reviewComment.length}/1000</span>
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={submittingReview || reviewComment.trim().length < 2}
                  className="px-5 py-2.5 rounded-xl bg-zinc-950 text-white text-xs font-semibold hover:bg-pink-600 transition-colors cursor-pointer disabled:opacity-50"
                >
                  {submittingReview ? 'Posting...' : 'Post Review'}
                </button>
              </>
            )}
          </form>
        </div>

        <div className="lg:col-span-7 space-y-4">
          {productReviews.length === 0 ? (
            <div className="rounded-2xl border border-pink-100 p-6 text-sm text-zinc-500">
              No reviews yet for this item. Verified House of Omotuns shoppers can leave the first review!
            </div>
          ) : (
            productReviews.map((rev) => {
              const canDelete = Boolean(isAdmin || (user && user.emailVerified && rev.userId === user.uid));
              const confirming = confirmDeleteReviewId === rev.id;
              return (
                <div key={rev.id} className="rounded-2xl border border-pink-100 bg-white p-5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-semibold text-zinc-900">{rev.userName}</span>
                      {rev.verifiedPurchase && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 font-medium border border-emerald-200">
                          <Check className="w-3 h-3" />
                          Verified Buyer
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-xs text-zinc-400">{formatDateTime(rev.createdAt)}</span>
                      {canDelete && !confirming && (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteReviewId(rev.id)}
                          className="text-xs text-zinc-400 hover:text-rose-600 p-1 cursor-pointer"
                          title="Delete review"
                          aria-label="Delete review"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-0.5 mt-1.5">
                    {[1, 2, 3, 4, 5].map((s) => (
                      <Star
                        key={s}
                        className={`w-3.5 h-3.5 ${
                          s <= rev.rating ? 'fill-amber-400 text-amber-400' : 'text-zinc-200'
                        }`}
                      />
                    ))}
                  </div>
                  <p className="mt-2.5 text-sm text-zinc-700 leading-relaxed whitespace-pre-line">
                    {rev.comment}
                  </p>
                  {rev.adminReply && rev.adminReply.trim().length > 0 && (
                    <div className="mt-3 rounded-xl bg-rose-50/70 border border-pink-100 p-3 text-xs">
                      <p className="font-semibold text-[#9A7210]">House of Omotuns Response</p>
                      <p className="text-zinc-700 mt-1 leading-relaxed">{rev.adminReply}</p>
                    </div>
                  )}
                  {confirming && (
                    <div className="mt-3 flex items-center gap-2 text-xs">
                      <span className="text-rose-700 font-medium">Delete this review?</span>
                      <button
                        type="button"
                        onClick={async () => {
                          await deleteReview(rev.id);
                          setConfirmDeleteReviewId(null);
                        }}
                        className="px-2.5 py-1 rounded-lg bg-rose-600 text-white font-semibold hover:bg-rose-700 cursor-pointer"
                      >
                        Yes, Delete
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteReviewId(null)}
                        className="px-2.5 py-1 rounded-lg border border-zinc-200 text-zinc-600 hover:bg-zinc-50 cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </section>

      {/* Related Products */}
      {relatedProducts.length > 0 && (
        <section className="mt-14 pt-10 border-t border-pink-100">
          <h2 className="font-display text-2xl font-semibold text-zinc-900 mb-6">
            More from {product.category}
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {relatedProducts.map((rel) => (
              <ProductCard key={rel.id} product={rel} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
