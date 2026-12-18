import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { User as SupabaseAuthUser } from '@supabase/supabase-js';
import {
  IS_SUPABASE_CONFIG_VALID,
  SUPABASE_CONFIG_ERROR_MESSAGE,
  SupabaseBannerRow,
  SupabaseCategoryRow,
  SupabaseNotificationRow,
  SupabaseOrderRow,
  SupabaseProductRow,
  SupabasePromoRow,
  SupabaseReviewRow,
  SupabaseSettingsRow,
  getSupabaseWriteClient,
  isColumnMissingError,
  isTableMissingError,
  mapSupabaseRowToBanner,
  mapSupabaseRowToCategory,
  mapSupabaseRowToNotification,
  mapSupabaseRowToOrder,
  mapSupabaseRowToProduct,
  mapSupabaseRowToPromo,
  mapSupabaseRowToReview,
  mapSupabaseRowToSettings,
  supabase,
} from '../lib/supabase';
import {
  ADMIN_EMAIL,
  AdminNotification,
  AppRoute,
  AppUser,
  BRAND_LOGO_URL,
  Banner,
  CATEGORIES,
  CartItem,
  Category,
  CategoryName,
  ColorVariant,
  DEFAULT_PROMO_IMAGE,
  DeliveryMethod,
  Order,
  OrderItem,
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
  Product,
  PromoBanner,
  Review,
  ReviewStatus,
  StoreSettings,
  UserProfile,
  normalizeCategoryList,
  normalizeOrderStatus,
} from '../types';
import {
  DEFAULT_BANNER,
  DEFAULT_CATEGORIES,
  DEFAULT_SETTINGS,
  STORE_ADDRESS,
  isDeletedStuckOrder,
  isLegacyStoreAddress,
  matchesOrderReferenceOrId,
  normalizeStorePickupAddress,
} from '../data/seedData';
import { dispatchOrderConfirmationEmail, sendOrderStatusEmail } from '../utils/orderEmail';
import { getFullProductDescription } from '../utils/productCopy';
import { sanitizeId } from '../utils/format';
import {
  adjustProductStockForOrderItems,
  findColorVariant,
  getProductTotalStock,
  getVariantAvailableStock,
  getVariantDisplayImage,
  getVariantEffectivePrice,
  hasColorVariants,
  normalizeColorVariants,
} from '../utils/variants';

const CANONICAL_SITE_ORIGIN = 'https://houseofomotuns.com';
const DEFAULT_OG_IMAGE = `${CANONICAL_SITE_ORIGIN}/og-image.jpg`;

function setMetaContent(attr: 'name' | 'property', key: string, content: string): void {
  if (typeof document === 'undefined') return;
  let el = document.querySelector(`meta[${attr}="${key}"]`);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

function mapSupabaseAuthUser(u: SupabaseAuthUser | null | undefined): AppUser | null {
  if (!u) return null;
  const meta = (u.user_metadata || {}) as Record<string, unknown>;
  const appMeta = (u.app_metadata || {}) as Record<string, unknown>;
  const provider = String(appMeta.provider || '').toLowerCase();
  const displayName =
    (typeof meta.full_name === 'string' && meta.full_name.trim()) ||
    (typeof meta.name === 'string' && meta.name.trim()) ||
    (u.email ? u.email.split('@')[0] : null);
  const emailVerified = Boolean(
    u.email_confirmed_at ||
      (u as { confirmed_at?: string | null }).confirmed_at ||
      provider === 'google'
  );
  return {
    uid: u.id,
    email: u.email ?? null,
    displayName,
    emailVerified,
  };
}

interface ToastMessage {
  id: number;
  text: string;
  tone: 'success' | 'error' | 'info';
}

interface StoreContextValue {
  // Navigation
  route: AppRoute;
  selectedProductId: string | null;
  selectedBlogSlug: string | null;
  selectedCategory: CategoryName | 'All';
  searchQuery: string;
  navigate: (
    route: AppRoute,
    options?: { productId?: string; category?: CategoryName | 'All'; blogSlug?: string | null }
  ) => void;
  setSelectedCategory: (cat: CategoryName | 'All') => void;
  setSearchQuery: (q: string) => void;

  // Data
  products: Product[];
  categories: Category[];
  banner: Banner;
  promos: PromoBanner[];
  activePromo: PromoBanner;
  activePromos: PromoBanner[];
  promosTableMissing: boolean;
  settings: StoreSettings;
  reviews: Review[];
  orders: Order[];
  adminNotifications: AdminNotification[];
  unreadNotificationCount: number;
  allCustomers: UserProfile[];
  loadingCatalog: boolean;

  // Auth
  user: AppUser | null;
  userProfile: UserProfile | null;
  isAdmin: boolean;
  authLoading: boolean;
  showWelcomeModal: boolean;
  dismissWelcomeModal: () => void;
  signInWithGoogle: () => Promise<void>;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  signUpWithEmail: (name: string, email: string, password: string) => Promise<void>;
  resendVerificationEmail: () => Promise<void>;
  logout: () => Promise<void>;
  saveUserProfile: (updates: Partial<UserProfile>) => Promise<void>;

  // Cart & Wishlist
  cart: CartItem[];
  wishlistIds: string[];
  cartCount: number;
  cartSubtotal: number;
  addToCart: (product: Product, size: string, color: string, quantity?: number) => Promise<void>;
  updateCartQuantity: (itemId: string, quantity: number) => Promise<void>;
  removeFromCart: (itemId: string) => Promise<void>;
  clearCart: () => Promise<void>;
  toggleWishlist: (productId: string) => Promise<void>;
  calculateDeliveryFee: (subtotal: number, state: string, method: DeliveryMethod) => number;
  calculateWaybillFee: (method: DeliveryMethod) => number;

  // Orders & Reviews
  lastOrder: Order | null;
  initialTrackingQuery: string;
  initialTrackingEmail: string;
  placeBankTransferOrder: (payload: {
    customerName: string;
    customerEmail: string;
    customerPhone: string;
    address: string;
    city: string;
    state: string;
    deliveryMethod: DeliveryMethod;
    recipientIsMe: boolean;
    recipientName?: string;
    recipientPhone?: string;
    orderNote?: string;
    receiptImage: string;
  }) => Promise<Order>;
  confirmOrderPayment: (order: Order) => Promise<void>;
  verifyBankTransferOrder: (order: Order) => Promise<void>;
  verifyAndConfirmOrder: (order: Order) => Promise<void>;
  rejectBankTransferReceipt: (order: Order, reason: string) => Promise<void>;
  sendOrderConfirmationEmail: (order: Order, options?: { copyAndOpenMail?: boolean }) => Promise<void>;
  lookupOrderForTracking: (code: string, email?: string) => Promise<Order | null>;
  submitReview: (productId: string, rating: number, comment: string) => Promise<void>;
  moderateReview: (
    reviewId: string,
    updates: { status?: ReviewStatus; adminReply?: string }
  ) => Promise<void>;
  deleteReview: (reviewId: string) => Promise<void>;
  fetchAllReviews: () => Promise<void>;

  // Admin Operations
  saveProduct: (product: Omit<Product, 'createdAt' | 'updatedAt'>, isNew: boolean) => Promise<void>;
  saveProductsBulk: (products: Array<Omit<Product, 'createdAt' | 'updatedAt'>>) => Promise<number>;
  quickUpdateProductStock: (
    product: Product,
    nextColorVariants: ColorVariant[],
    nextTotalStock: number
  ) => Promise<void>;
  deleteProduct: (productId: string) => Promise<void>;
  toggleProductVisibility: (product: Product) => Promise<void>;
  saveCategory: (category: Category) => Promise<void>;
  saveBanner: (banner: Banner) => Promise<void>;
  refreshPromos: () => Promise<void>;
  savePromo: (promo: PromoBanner) => Promise<boolean>;
  savePromosBulk: (promos: PromoBanner[]) => Promise<number>;
  togglePromoActive: (promo: PromoBanner) => Promise<void>;
  deletePromo: (promoId: string) => Promise<void>;
  saveSettings: (settings: StoreSettings) => Promise<void>;
  markNotificationRead: (notificationId: string) => Promise<void>;
  markAllNotificationsRead: () => Promise<void>;
  updateOrderStatus: (
    orderId: string,
    status: OrderStatus,
    paymentStatus?: PaymentStatus,
    rejectionReason?: string
  ) => Promise<void>;
  fetchAllCustomers: () => Promise<void>;

  // Toast
  toasts: ToastMessage[];
  showToast: (text: string, tone?: 'success' | 'error' | 'info') => void;
}

const StoreContext = createContext<StoreContextValue | null>(null);

const LOCAL_CART_KEY = 'hoo_cart_v1';
const LOCAL_WISHLIST_KEY = 'hoo_wishlist_v1';
const LOCAL_ORDERS_KEY = 'hoo_local_orders_v1';
const LOCAL_LAST_ORDER_KEY = 'hoo_last_order_v1';
const LOCAL_REVIEWS_KEY = 'hoo_cached_reviews_v1';
const LOCAL_SETTINGS_KEY = 'hoo_cached_settings_v1';
const LOCAL_CATEGORIES_KEY = 'hoo_cached_categories_v1';
const LOCAL_BANNER_KEY = 'hoo_cached_banner_v1';

function readLocalJson<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

function writeLocalJson(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore storage quota errors
  }
}

function isPaystackOrder(order?: Partial<Order> | null): boolean {
  if (!order) return false;
  const ps = String(order.paymentStatus || '').trim().toLowerCase();
  const pm = String(order.paymentMethod || '').trim().toLowerCase();
  return ps === 'paid - paystack' || pm.includes('paystack');
}

function normalizeLegacyOrder(order: Order): Order {
  const isPickupOrder =
    order.deliveryMethod === 'Pick up in store' || order.deliveryMethod === 'Pickup';
  const normalizedAddress =
    isPickupOrder && isLegacyStoreAddress(order.address) ? STORE_ADDRESS : order.address;
  const normalizedCity =
    isPickupOrder && isLegacyStoreAddress(order.address) && order.city === 'Ifo'
      ? 'Ojokoro'
      : order.city;
  const normalizedState =
    isPickupOrder && isLegacyStoreAddress(order.address) && order.state === 'Ogun'
      ? 'Lagos'
      : order.state;

  const normalizedStatus = normalizeOrderStatus(order.status);
  const statusImpliesPaid =
    normalizedStatus === 'Paid' ||
    normalizedStatus === 'Processing' ||
    normalizedStatus === 'Shipped' ||
    normalizedStatus === 'Ready for Pickup' ||
    normalizedStatus === 'Delivered';

  if ((isPaystackOrder(order) || statusImpliesPaid) && order.paymentStatus !== 'Payment Rejected') {
    const fallbackPaidAt =
      order.paidAt || (typeof order.createdAt === 'string' ? order.createdAt : undefined);
    return {
      ...order,
      status: normalizedStatus,
      address: normalizedAddress,
      city: normalizedCity,
      state: normalizedState,
      paymentStatus:
        order.paymentStatus && order.paymentStatus !== 'Awaiting Verification'
          ? order.paymentStatus
          : 'Paid',
      ...(fallbackPaidAt ? { paidAt: fallbackPaidAt } : {}),
    };
  }

  if (
    normalizedStatus !== order.status ||
    normalizedAddress !== order.address ||
    normalizedCity !== order.city ||
    normalizedState !== order.state
  ) {
    return {
      ...order,
      status: normalizedStatus,
      address: normalizedAddress,
      city: normalizedCity,
      state: normalizedState,
    };
  }
  return order;
}

function parseLocationState(
  pathname: string,
  search: string
): { route: AppRoute; productId?: string; blogSlug?: string | null; trackCode: string; trackEmail: string } {
  const params = new URLSearchParams(search);
  const trackCode = (params.get('track') || params.get('order') || '').trim();
  const trackEmail = (params.get('email') || '').trim();
  const cleanPath = pathname.replace(/\/+$/, '') || '/';
  const lower = cleanPath.toLowerCase();

  if (lower === '/track-order') {
    return { route: 'track-order', trackCode, trackEmail };
  }
  if (trackCode) {
    return { route: 'tracking', trackCode, trackEmail };
  }

  const productParam = (params.get('product') || '').trim();
  if (productParam) {
    return { route: 'product', productId: productParam, trackCode, trackEmail };
  }

  if (lower === '/shop') return { route: 'shop', trackCode, trackEmail };
  if (lower === '/cart') return { route: 'cart', trackCode, trackEmail };
  if (lower === '/checkout') return { route: 'checkout', trackCode, trackEmail };
  if (lower === '/order-success') return { route: 'order-success', trackCode, trackEmail };
  if (lower === '/account') return { route: 'account', trackCode, trackEmail };
  if (lower === '/tracking') {
    return { route: 'tracking', trackCode, trackEmail };
  }
  if (lower === '/wishlist') return { route: 'wishlist', trackCode, trackEmail };
  if (lower === '/admin') return { route: 'admin', trackCode, trackEmail };
  if (lower === '/about' || lower === '/about-us') {
    return { route: 'about', trackCode, trackEmail };
  }
  if (lower === '/contact' || lower === '/contact-us') {
    return { route: 'contact', trackCode, trackEmail };
  }
  if (lower === '/privacy-policy' || lower === '/privacy') {
    return { route: 'privacy-policy', trackCode, trackEmail };
  }
  if (lower === '/terms' || lower === '/terms-and-conditions') {
    return { route: 'terms', trackCode, trackEmail };
  }
  if (lower === '/shipping-and-returns' || lower === '/shipping' || lower === '/returns') {
    return { route: 'shipping-and-returns', trackCode, trackEmail };
  }
  if (lower === '/cookie-policy' || lower === '/cookies') {
    return { route: 'cookie-policy', trackCode, trackEmail };
  }
  if (lower === '/blog' || lower === '/journal') {
    return { route: 'blog', blogSlug: null, trackCode, trackEmail };
  }
  if (lower.startsWith('/blog/')) {
    const slug = decodeURIComponent(cleanPath.slice('/blog/'.length)).trim() || null;
    return { route: 'blog', blogSlug: slug, trackCode, trackEmail };
  }
  if (lower === '/product') {
    return { route: 'product', trackCode, trackEmail };
  }
  if (lower.startsWith('/product/')) {
    const productId = decodeURIComponent(cleanPath.slice('/product/'.length)).trim();
    return { route: 'product', productId: productId || undefined, trackCode, trackEmail };
  }

  return { route: 'home', trackCode, trackEmail };
}

function buildRoutePath(
  nextRoute: AppRoute,
  options?: { productId?: string; blogSlug?: string | null }
): string {
  switch (nextRoute) {
    case 'home':
      return '/';
    case 'shop':
      return '/shop';
    case 'product':
      return options?.productId ? `/product/${encodeURIComponent(options.productId)}` : '/product';
    case 'cart':
      return '/cart';
    case 'checkout':
      return '/checkout';
    case 'order-success':
      return '/order-success';
    case 'account':
      return '/account';
    case 'tracking':
      return '/tracking';
    case 'track-order':
      return '/track-order';
    case 'wishlist':
      return '/wishlist';
    case 'admin':
      return '/admin';
    case 'about':
      return '/about';
    case 'contact':
      return '/contact';
    case 'privacy-policy':
      return '/privacy-policy';
    case 'terms':
      return '/terms';
    case 'shipping-and-returns':
      return '/shipping-and-returns';
    case 'cookie-policy':
      return '/cookie-policy';
    case 'blog':
      return options?.blogSlug ? `/blog/${encodeURIComponent(options.blogSlug)}` : '/blog';
    default:
      return '/';
  }
}

const ROUTE_META: Record<AppRoute, { title: string; description: string }> = {
  home: {
    title: 'House of Omotuns — Shop Smart, Live Stylish',
    description:
      'Shop Smart... Live Stylish... Curated luxury fashion, home & kitchen appliances, beauty & wellness, and baby & kiddies essentials delivered across Nigeria.',
  },
  shop: {
    title: 'Shop All Collections | House of Omotuns',
    description:
      'Browse authentic fashion accessories, watches, handbags, eyewear, home & kitchen appliances, beauty essentials, and kiddies wear at House of Omotuns.',
  },
  product: {
    title: 'Product Details | House of Omotuns',
    description:
      'View detailed product specifications, verified customer reviews, pricing in Naira, and nationwide Nigeria delivery options at House of Omotuns.',
  },
  cart: {
    title: 'Shopping Bag | House of Omotuns',
    description: 'Review your selected items and delivery totals before checkout at House of Omotuns.',
  },
  checkout: {
    title: 'Secure Checkout | House of Omotuns',
    description:
      'Complete your House of Omotuns order via verified Bank Transfer or free Lagos store pickup.',
  },
  'order-success': {
    title: 'Order Confirmed | House of Omotuns',
    description: 'Thank you for shopping with House of Omotuns. Track your order status in real time.',
  },
  account: {
    title: 'My Account | House of Omotuns',
    description: 'Manage your profile, saved delivery details, wishlist, and order history at House of Omotuns.',
  },
  tracking: {
    title: 'Track Your Order | House of Omotuns',
    description: 'Check real-time order verification, dispatch, and delivery status at House of Omotuns.',
  },
  'track-order': {
    title: 'Track Your Order | House of Omotuns',
    description: 'Enter your order code to check real-time order status and view items at House of Omotuns.',
  },
  wishlist: {
    title: 'Saved Wishlist | House of Omotuns',
    description: 'View your saved favorite items from House of Omotuns.',
  },
  admin: {
    title: 'Store Admin Dashboard | House of Omotuns',
    description: 'Manage products, orders, customer reviews, and store settings.',
  },
  about: {
    title: 'About Us | House of Omotuns',
    description:
      'Learn about House of Omotuns in Ojokoro, Lagos State — our story, curated product standards, and commitment to smart, stylish living across Nigeria.',
  },
  contact: {
    title: 'Contact Us | House of Omotuns',
    description:
      'Get in touch with House of Omotuns via contact form, email, WhatsApp (+234 802 666 4757), phone, or visit our Lagos store.',
  },
  'privacy-policy': {
    title: 'Privacy Policy | House of Omotuns',
    description:
      'Read how House of Omotuns collects, uses, and protects your data, plus information on cookies and Google AdSense.',
  },
  terms: {
    title: 'Terms & Conditions | House of Omotuns',
    description:
      'Review House of Omotuns terms of service covering Naira pricing, bank transfer verification, nationwide shipping, and returns.',
  },
  'shipping-and-returns': {
    title: 'Shipping & Returns | House of Omotuns',
    description:
      'Full guide to House of Omotuns Lagos delivery, nationwide interstate waybill fees, free store pickup, and 7-day return policy.',
  },
  'cookie-policy': {
    title: 'Cookie Policy | House of Omotuns',
    description:
      'Understand how House of Omotuns and Google AdSense use cookies and browser storage to improve your experience.',
  },
  blog: {
    title: 'Style & Shopping Journal | House of Omotuns',
    description:
      'Original fashion styling guides, accessory care tips, Lagos delivery guides, and smart home buying advice from House of Omotuns.',
  },
};

export const StoreProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const initialParams = useMemo(() => {
    if (typeof window === 'undefined') {
      return { route: 'home' as AppRoute, trackCode: '', trackEmail: '', productId: undefined, blogSlug: null };
    }
    return parseLocationState(window.location.pathname, window.location.search);
  }, []);

  const [route, setRoute] = useState<AppRoute>(() => {
    if (initialParams.trackCode || initialParams.route !== 'home') {
      return initialParams.route;
    }
    if (typeof window !== 'undefined' && window.location.pathname === '/') {
      return 'home';
    }
    try {
      const saved = sessionStorage.getItem('hoo_active_route_v1') as AppRoute | null;
      if (saved) return saved;
    } catch {
      // ignore storage errors
    }
    return 'home';
  });
  const [initialTrackingQuery] = useState(initialParams.trackCode);
  const [initialTrackingEmail] = useState(initialParams.trackEmail);
  const [selectedProductId, setSelectedProductId] = useState<string | null>(() => {
    if (initialParams.productId) return initialParams.productId;
    try {
      return sessionStorage.getItem('hoo_selected_product_v1') || null;
    } catch {
      return null;
    }
  });
  const [selectedBlogSlug, setSelectedBlogSlug] = useState<string | null>(
    () => initialParams.blogSlug ?? null
  );
  const [selectedCategory, setSelectedCategory] = useState<CategoryName | 'All'>('All');
  const [searchQuery, setSearchQuery] = useState('');

  const [supabaseProducts, setSupabaseProducts] = useState<Product[]>([]);
  const [hasLoadedProducts, setHasLoadedProducts] = useState(false);
  const [categories, setCategories] = useState<Category[]>(() => {
    const cached = readLocalJson<Category[]>(LOCAL_CATEGORIES_KEY);
    return Array.isArray(cached) && cached.length === CATEGORIES.length ? cached : DEFAULT_CATEGORIES;
  });
  const [banner, setBanner] = useState<Banner>(() => {
    const cached = readLocalJson<Banner>(LOCAL_BANNER_KEY);
    return cached && typeof cached === 'object' ? { ...DEFAULT_BANNER, ...cached } : DEFAULT_BANNER;
  });
  const [promos, setPromos] = useState<PromoBanner[]>([]);
  const [promosTableMissing, setPromosTableMissing] = useState(false);
  const [settings, setSettings] = useState<StoreSettings>(() => {
    const cached = readLocalJson<Partial<StoreSettings>>(LOCAL_SETTINGS_KEY);
    return cached && typeof cached === 'object'
      ? {
          ...DEFAULT_SETTINGS,
          ...cached,
          adminEmail: cached.adminEmail || ADMIN_EMAIL,
          pickupAddress: normalizeStorePickupAddress(cached.pickupAddress),
        }
      : { ...DEFAULT_SETTINGS, adminEmail: ADMIN_EMAIL };
  });
  const [reviews, setReviews] = useState<Review[]>(() => {
    const cached = readLocalJson<Review[]>(LOCAL_REVIEWS_KEY);
    return Array.isArray(cached) ? cached : [];
  });
  const [supabaseOrders, setSupabaseOrders] = useState<Order[]>(() => {
    const cached = readLocalJson<Order[]>(LOCAL_ORDERS_KEY);
    return Array.isArray(cached)
      ? cached.filter((o) => !isDeletedStuckOrder(o)).map(normalizeLegacyOrder)
      : [];
  });
  const [adminNotifications, setAdminNotifications] = useState<AdminNotification[]>([]);
  const [allCustomers, setAllCustomers] = useState<UserProfile[]>([]);
  const [lastOrder, setLastOrder] = useState<Order | null>(() =>
    readLocalJson<Order>(LOCAL_LAST_ORDER_KEY)
  );

  const [user, setUser] = useState<AppUser | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [authLoading, setAuthLoading] = useState(true);

  const [rawCart, setRawCart] = useState<CartItem[]>(() => {
    const raw = readLocalJson<CartItem[]>(LOCAL_CART_KEY);
    return Array.isArray(raw) ? raw : [];
  });
  const [wishlistIds, setWishlistIds] = useState<string[]>(() => {
    const raw = readLocalJson<string[]>(LOCAL_WISHLIST_KEY);
    return Array.isArray(raw) ? raw : [];
  });

  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [showWelcomeModal, setShowWelcomeModal] = useState(false);
  const toastedOrderNotificationsRef = useRef<Set<string>>(new Set());
  const productsFetchGenRef = useRef(0);
  const productsCategoriesColRef = useRef<boolean | null>(null);
  const userProfilesMissingRef = useRef(false);
  const selectedProductIdRef = useRef<string | null>(selectedProductId);
  selectedProductIdRef.current = selectedProductId;

  const dismissWelcomeModal = useCallback(() => {
    setShowWelcomeModal(false);
  }, []);

  const showToast = useCallback((text: string, tone: 'success' | 'error' | 'info' = 'success') => {
    const id = Date.now() + Math.floor(Math.random() * 1000);
    setToasts((prev) => [...prev, { id, text, tone }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3500);
  }, []);

  const isAdmin = Boolean(user && user.email?.toLowerCase() === ADMIN_EMAIL && user.emailVerified);

  const products = supabaseProducts;

  const cart = useMemo<CartItem[]>(() => {
    return rawCart.map((item) => {
      const liveProduct = products.find((p) => p.id === item.productId);
      if (!liveProduct) return item;
      const colorImage = getVariantDisplayImage(liveProduct, item.color);
      const colorPrice = getVariantEffectivePrice(liveProduct, item.color);
      return {
        ...item,
        name: liveProduct.name,
        image: colorImage || liveProduct.images[0] || item.image,
        price: colorPrice,
      };
    });
  }, [rawCart, products]);

  useEffect(() => {
    writeLocalJson(LOCAL_CART_KEY, rawCart);
  }, [rawCart]);

  useEffect(() => {
    writeLocalJson(LOCAL_WISHLIST_KEY, wishlistIds);
  }, [wishlistIds]);

  const navigate = useCallback(
    (
      nextRoute: AppRoute,
      options?: { productId?: string; category?: CategoryName | 'All'; blogSlug?: string | null }
    ) => {
      const resolvedProductId = options?.productId ?? selectedProductId ?? undefined;
      const resolvedBlogSlug =
        options?.blogSlug !== undefined ? options.blogSlug : nextRoute === 'blog' ? null : selectedBlogSlug;

      if (options?.productId !== undefined) {
        setSelectedProductId(options.productId);
        try {
          sessionStorage.setItem('hoo_selected_product_v1', options.productId);
        } catch {
          // ignore
        }
      }
      if (nextRoute === 'blog') {
        setSelectedBlogSlug(options?.blogSlug ?? null);
      } else if (options?.blogSlug !== undefined) {
        setSelectedBlogSlug(options.blogSlug);
      }
      if (options?.category !== undefined) setSelectedCategory(options.category);
      setRoute(nextRoute);
      try {
        sessionStorage.setItem('hoo_active_route_v1', nextRoute);
      } catch {
        // ignore
      }
      if (typeof window !== 'undefined') {
        const nextPath = buildRoutePath(nextRoute, {
          productId: nextRoute === 'product' ? resolvedProductId : undefined,
          blogSlug: nextRoute === 'blog' ? resolvedBlogSlug : undefined,
        });
        if (window.location.pathname !== nextPath) {
          window.history.pushState({}, '', nextPath);
        }
      }
      window.scrollTo({ top: 0, behavior: 'auto' });
    },
    [selectedBlogSlug, selectedProductId]
  );

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handlePopState = () => {
      const parsed = parseLocationState(window.location.pathname, window.location.search);
      setRoute(parsed.route);
      if (parsed.productId !== undefined) {
        setSelectedProductId(parsed.productId);
      }
      setSelectedBlogSlug(parsed.blogSlug ?? null);
      window.scrollTo({ top: 0, behavior: 'auto' });
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const activeProduct =
      route === 'product'
        ? products.find((p) => p.id === selectedProductId) || products[0]
        : undefined;

    if (route === 'product' && activeProduct) {
      const priceText = Math.max(0, Number(activeProduct.price) || 0).toLocaleString('en-NG');
      const ogTitle = `${activeProduct.name} - ₦${priceText} | House of Omotuns`;
      const ogDescription = getFullProductDescription(activeProduct);
      const ogImage = DEFAULT_OG_IMAGE;
      const ogUrl = `${CANONICAL_SITE_ORIGIN}/?product=${encodeURIComponent(activeProduct.id)}&buy_now=true`;

      document.title = ogTitle;
      setMetaContent('name', 'description', ogDescription);
      setMetaContent('property', 'og:title', ogTitle);
      setMetaContent('property', 'og:description', ogDescription);
      setMetaContent('property', 'og:image', ogImage);
      setMetaContent('property', 'og:url', ogUrl);
      setMetaContent('name', 'twitter:title', ogTitle);
      setMetaContent('name', 'twitter:description', ogDescription);
      setMetaContent('name', 'twitter:image', ogImage);
      return;
    }

    const meta = ROUTE_META[route] || ROUTE_META.home;
    const routePath = buildRoutePath(route, {
      productId: route === 'product' ? selectedProductId ?? undefined : undefined,
      blogSlug: route === 'blog' ? selectedBlogSlug : undefined,
    });
    const ogUrl = `${CANONICAL_SITE_ORIGIN}${routePath}`;

    document.title = meta.title;
    setMetaContent('name', 'description', meta.description);
    setMetaContent('property', 'og:title', meta.title);
    setMetaContent('property', 'og:description', meta.description);
    setMetaContent('property', 'og:image', DEFAULT_OG_IMAGE);
    setMetaContent('property', 'og:url', ogUrl);
    setMetaContent('name', 'twitter:title', meta.title);
    setMetaContent('name', 'twitter:description', meta.description);
    setMetaContent('name', 'twitter:image', DEFAULT_OG_IMAGE);
  }, [route, selectedProductId, selectedBlogSlug, products]);

  // Supabase Auth listener & user_profiles sync
  const syncUserProfileFromSupabase = useCallback(async (appUser: AppUser | null) => {
    if (!appUser) {
      setUserProfile(null);
      setAllCustomers([]);
      return;
    }
    const isStoreAdmin = appUser.email?.toLowerCase() === ADMIN_EMAIL;
    const fallbackProfile: UserProfile = {
      uid: appUser.uid,
      email: appUser.email || '',
      displayName: appUser.displayName || appUser.email?.split('@')[0] || 'Customer',
      phone: '',
      defaultAddress: '',
      defaultCity: '',
      defaultState: 'Lagos',
      role: isStoreAdmin ? 'admin' : 'customer',
    };

    if (userProfilesMissingRef.current) {
      setUserProfile(fallbackProfile);
      return;
    }

    try {
      const { data, error } = await supabase
        .from('user_profiles')
        .select('*')
        .eq('uid', appUser.uid)
        .maybeSingle();

      if (error) {
        if (isTableMissingError(error)) {
          userProfilesMissingRef.current = true;
        }
        setUserProfile(fallbackProfile);
        return;
      }

      if (data) {
        const row = data as {
          uid: string;
          email?: string;
          display_name?: string;
          phone?: string;
          default_address?: string;
          default_city?: string;
          default_state?: string;
          role?: string;
          cart_items?: CartItem[];
          wishlist_ids?: string[];
        };
        setUserProfile({
          uid: row.uid,
          email: row.email || fallbackProfile.email,
          displayName: row.display_name || fallbackProfile.displayName,
          phone: row.phone || '',
          defaultAddress: row.default_address || '',
          defaultCity: row.default_city || '',
          defaultState: row.default_state || 'Lagos',
          role: row.role === 'admin' || isStoreAdmin ? 'admin' : 'customer',
        });
        if (Array.isArray(row.cart_items) && row.cart_items.length > 0 && rawCart.length === 0) {
          setRawCart(row.cart_items);
        }
        if (Array.isArray(row.wishlist_ids) && row.wishlist_ids.length > 0 && wishlistIds.length === 0) {
          setWishlistIds(row.wishlist_ids);
        }
      } else {
        setUserProfile(fallbackProfile);
        void supabase.from('user_profiles').upsert(
          {
            uid: fallbackProfile.uid,
            email: fallbackProfile.email,
            display_name: fallbackProfile.displayName,
            phone: '',
            default_address: '',
            default_city: '',
            default_state: 'Lagos',
            role: fallbackProfile.role,
          },
          { onConflict: 'uid' }
        );
      }
    } catch {
      setUserProfile(fallbackProfile);
    }
  }, [rawCart.length, wishlistIds.length]);

  useEffect(() => {
    let mounted = true;
    void supabase.auth.getSession().then(({ data }) => {
      if (!mounted) return;
      const mapped = mapSupabaseAuthUser(data.session?.user);
      setUser(mapped);
      void syncUserProfileFromSupabase(mapped);
      setAuthLoading(false);
    });

    const { data: authSub } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!mounted) return;
      const mapped = mapSupabaseAuthUser(session?.user);
      setUser(mapped);
      void syncUserProfileFromSupabase(mapped);
      setAuthLoading(false);
    });

    return () => {
      mounted = false;
      authSub.subscription.unsubscribe();
    };
  }, [syncUserProfileFromSupabase]);

  // Live Products Loader & Realtime Subscription from Supabase `products` table
  const fetchProductsFromSupabase = useCallback(async () => {
    const gen = ++productsFetchGenRef.current;
    if (!IS_SUPABASE_CONFIG_VALID) {
      console.error('Supabase products fetch error: missing or invalid VITE_SUPABASE_ANON_KEY');
      setSupabaseProducts([]);
      setHasLoadedProducts(true);
      return;
    }

    const client = isAdmin ? getSupabaseWriteClient() : supabase;

    try {
      const buildMetaSelect = (withCategoriesCol: boolean) => {
        const cols = withCategoriesCol
          ? 'id,name,price,description,video_url,category,categories,stock,is_active,created_at'
          : 'id,name,price,description,video_url,category,stock,is_active,created_at';
        return isAdmin
          ? client.from('products').select(cols)
          : client.from('products').select(cols).eq('is_active', true);
      };

      const tryWithCategoriesCol = productsCategoriesColRef.current !== false;
      let { data: metaData, error: metaError } = await buildMetaSelect(tryWithCategoriesCol).order(
        'created_at',
        { ascending: false }
      );

      if (
        metaError &&
        tryWithCategoriesCol &&
        String((metaError as { code?: string }).code || '') === '42703'
      ) {
        productsCategoriesColRef.current = false;
        const retryRes = await buildMetaSelect(false).order('created_at', { ascending: false });
        metaData = retryRes.data;
        metaError = retryRes.error;
      } else if (!metaError && tryWithCategoriesCol) {
        productsCategoriesColRef.current = true;
      }

      if (gen !== productsFetchGenRef.current) return;

      if (metaError) {
        console.error('Supabase products fetch error:', metaError);
        setSupabaseProducts([]);
        return;
      }

      const lightRows = (
        Array.isArray(metaData) ? (metaData as unknown as SupabaseProductRow[]) : []
      ).filter((row) => Boolean(row?.id));

      if (lightRows.length === 0) {
        setSupabaseProducts([]);
        setHasLoadedProducts(true);
        return;
      }

      const fetchChunkWithFallback = async (ids: string[]): Promise<SupabaseProductRow[]> => {
        if (ids.length === 0 || gen !== productsFetchGenRef.current) return [];
        const chunkCols =
          productsCategoriesColRef.current === true
            ? 'id,name,price,description,image_url,images,video_url,category,categories,stock,is_active,created_at'
            : 'id,name,price,description,image_url,images,video_url,category,stock,is_active,created_at';
        const { data, error } = await client.from('products').select(chunkCols).in('id', ids);

        if (!error) {
          return Array.isArray(data) ? (data as unknown as SupabaseProductRow[]) : [];
        }

        if (ids.length > 1) {
          const mid = Math.ceil(ids.length / 2);
          const [left, right] = await Promise.all([
            fetchChunkWithFallback(ids.slice(0, mid)),
            fetchChunkWithFallback(ids.slice(mid)),
          ]);
          return [...left, ...right];
        }

        const fallbackCols =
          productsCategoriesColRef.current === true
            ? 'id,name,price,description,image_url,video_url,category,categories,stock,is_active,created_at'
            : 'id,name,price,description,image_url,video_url,category,stock,is_active,created_at';
        const { data: fallbackData, error: fallbackError } = await client
          .from('products')
          .select(fallbackCols)
          .eq('id', ids[0]);

        if (fallbackError) {
          console.error(`Supabase product ${ids[0]} fetch error:`, fallbackError);
          return [];
        }
        return Array.isArray(fallbackData) ? (fallbackData as unknown as SupabaseProductRow[]) : [];
      };

      const hydratedById = new Map<string, Product>();
      const mergeIntoState = () => {
        if (gen !== productsFetchGenRef.current) return;
        setSupabaseProducts((prev) => {
          const prevById = new Map(prev.map((p) => [p.id, p]));
          return lightRows.map((light) => {
            const id = String(light.id);
            const hydrated = hydratedById.get(id);
            if (hydrated) return hydrated;
            const lightMapped = mapSupabaseRowToProduct(light);
            const previous = prevById.get(id);
            return previous && previous.images.length > 0
              ? { ...lightMapped, images: previous.images }
              : lightMapped;
          });
        });
      };

      const allIds = lightRows.map((r) => String(r.id));
      const prioritySet = new Set<string>();
      const activePid = selectedProductIdRef.current;
      if (activePid && allIds.includes(activePid)) {
        prioritySet.add(activePid);
      }
      for (const id of allIds) {
        if (prioritySet.size >= 8) break;
        prioritySet.add(id);
      }

      const priorityRows = await fetchChunkWithFallback(Array.from(prioritySet));
      if (gen !== productsFetchGenRef.current) return;

      for (const row of priorityRows) {
        hydratedById.set(String(row.id), mapSupabaseRowToProduct(row));
      }
      mergeIntoState();
      setHasLoadedProducts(true);

      const remainingIds = allIds.filter((id) => !prioritySet.has(id));
      const CHUNK_SIZE = 6;
      const chunks: string[][] = [];
      for (let i = 0; i < remainingIds.length; i += CHUNK_SIZE) {
        chunks.push(remainingIds.slice(i, i + CHUNK_SIZE));
      }

      for (let i = 0; i < chunks.length; i += 2) {
        if (gen !== productsFetchGenRef.current) return;
        const batchPair = chunks.slice(i, i + 2);
        const results = await Promise.all(batchPair.map((c) => fetchChunkWithFallback(c)));
        if (gen !== productsFetchGenRef.current) return;
        for (const rows of results) {
          for (const row of rows) {
            hydratedById.set(String(row.id), mapSupabaseRowToProduct(row));
          }
        }
        mergeIntoState();
      }
    } catch (err) {
      console.error('Supabase products fetch error:', err);
      if (gen === productsFetchGenRef.current) {
        setSupabaseProducts([]);
      }
    } finally {
      if (gen === productsFetchGenRef.current) {
        setHasLoadedProducts(true);
      }
    }
  }, [isAdmin]);

  useEffect(() => {
    void fetchProductsFromSupabase();

    let channel: ReturnType<typeof supabase.channel> | null = null;
    let realtimeTimer: ReturnType<typeof setTimeout> | null = null;
    try {
      channel = supabase
        .channel('public:products')
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'products' },
          () => {
            if (realtimeTimer) clearTimeout(realtimeTimer);
            realtimeTimer = setTimeout(() => {
              void fetchProductsFromSupabase();
            }, 1200);
          }
        )
        .subscribe();
    } catch {
      // Realtime optional
    }

    return () => {
      if (realtimeTimer) clearTimeout(realtimeTimer);
      if (channel) {
        void supabase.removeChannel(channel);
      }
    };
  }, [fetchProductsFromSupabase]);

  // Promos from Supabase
  const activePromos = useMemo<PromoBanner[]>(() => {
    const nowMs = Date.now();
    const matches = promos.filter((p) => {
      if (!p.isActive) return false;
      if (p.startsAt) {
        const startMs = Date.parse(p.startsAt);
        if (!Number.isNaN(startMs) && nowMs < startMs) return false;
      }
      if (p.endsAt) {
        const endMs = Date.parse(p.endsAt);
        if (!Number.isNaN(endMs) && nowMs > endMs) return false;
      }
      return true;
    });
    if (matches.length > 0) return matches;
    return [
      {
        id: 'default-free-delivery',
        title: 'FREE DELIVERY on Orders Above ₦200,000',
        subtitle:
          'Shop curated fashion, kitchen appliances, beauty & kiddies essentials delivered across Nigeria.',
        buttonText: 'Shop Now',
        buttonLink: 'All',
        imageUrl: DEFAULT_PROMO_IMAGE,
        isActive: true,
      },
    ];
  }, [promos]);

  const activePromo = activePromos[0];

  const fetchPromosFromSupabase = useCallback(async () => {
    const client = isAdmin ? getSupabaseWriteClient() : supabase;
    try {
      const base = isAdmin
        ? client.from('promos').select('*')
        : client.from('promos').select('*').eq('is_active', true);

      const { data, error } = await base.order('created_at', { ascending: false });
      if (error) {
        if (isTableMissingError(error)) {
          setPromosTableMissing(true);
          setPromos([]);
          return;
        }
        console.warn('Supabase promos fetch warning:', error.message);
        return;
      }

      setPromosTableMissing(false);
      const rows = Array.isArray(data) ? (data as SupabasePromoRow[]) : [];
      setPromos(rows.filter((r) => Boolean(r?.id)).map((r) => mapSupabaseRowToPromo(r)));
    } catch {
      // Silently keep default promo if network/table unavailable
    }
  }, [isAdmin]);

  useEffect(() => {
    void fetchPromosFromSupabase();
  }, [fetchPromosFromSupabase]);

  // Supabase Settings, Categories, Banners, Reviews Loader
  const fetchSettingsFromSupabase = useCallback(async () => {
    try {
      const { data, error } = await supabase
        .from('settings')
        .select('*')
        .eq('id', 'storeConfig')
        .maybeSingle();

      if (error) {
        if (!isTableMissingError(error)) {
          console.warn('Supabase settings fetch warning:', error.message);
        }
        return;
      }

      if (data) {
        const mapped = mapSupabaseRowToSettings(data as SupabaseSettingsRow);
        setSettings(mapped);
        writeLocalJson(LOCAL_SETTINGS_KEY, mapped);
      }
    } catch {
      // keep cached/default settings
    }
  }, []);

  const fetchCategoriesAndBannersFromSupabase = useCallback(async () => {
    try {
      const [catRes, banRes] = await Promise.all([
        supabase.from('categories').select('*').order('sort_order', { ascending: true }),
        supabase.from('banners').select('*').limit(1),
      ]);

      if (!catRes.error && Array.isArray(catRes.data) && catRes.data.length > 0) {
        const allowed = new Set<string>(CATEGORIES);
        const mappedCats = (catRes.data as SupabaseCategoryRow[])
          .map(mapSupabaseRowToCategory)
          .filter((c) => allowed.has(c.name))
          .sort((a, b) => a.sortOrder - b.sortOrder);
        if (mappedCats.length === CATEGORIES.length) {
          setCategories(mappedCats);
          writeLocalJson(LOCAL_CATEGORIES_KEY, mappedCats);
        }
      }

      if (!banRes.error && Array.isArray(banRes.data) && banRes.data.length > 0) {
        const mappedBanner = mapSupabaseRowToBanner(banRes.data[0] as SupabaseBannerRow);
        setBanner(mappedBanner);
        writeLocalJson(LOCAL_BANNER_KEY, mappedBanner);
      }
    } catch {
      // keep default/cached categories & banner
    }
  }, []);

  const fetchAllReviews = useCallback(async () => {
    try {
      const base = isAdmin
        ? supabase.from('reviews').select('*')
        : supabase.from('reviews').select('*').eq('status', 'published');
      const { data, error } = await base.order('created_at', { ascending: false });
      if (error) {
        if (!isTableMissingError(error)) {
          console.warn('Supabase reviews fetch warning:', error.message);
        }
        return;
      }
      const list = (Array.isArray(data) ? (data as SupabaseReviewRow[]) : []).map(
        mapSupabaseRowToReview
      );
      setReviews(list);
      writeLocalJson(LOCAL_REVIEWS_KEY, list);
    } catch {
      // Keep cached reviews
    }
  }, [isAdmin]);

  useEffect(() => {
    void fetchSettingsFromSupabase();
    void fetchCategoriesAndBannersFromSupabase();
    void fetchAllReviews();
  }, [fetchSettingsFromSupabase, fetchCategoriesAndBannersFromSupabase, fetchAllReviews]);

  // Supabase Notifications Loader & Realtime Subscription (Admin)
  const fetchAdminNotifications = useCallback(async () => {
    if (!isAdmin) {
      setAdminNotifications([]);
      return;
    }
    try {
      const client = getSupabaseWriteClient();
      const { data, error } = await client
        .from('notifications')
        .select('id,title,message,type,order_id,is_read,created_at')
        .order('created_at', { ascending: false })
        .limit(50);

      if (error) {
        console.warn('Supabase notifications fetch warning:', error.message);
        return;
      }

      const rows = Array.isArray(data) ? (data as unknown as SupabaseNotificationRow[]) : [];
      setAdminNotifications(rows.filter((r) => Boolean(r?.id)).map(mapSupabaseRowToNotification));
    } catch {
      // Non-fatal
    }
  }, [isAdmin]);

  // Supabase Orders Loader & Realtime Subscription
  const fetchOrdersFromSupabase = useCallback(async () => {
    try {
      const client = isAdmin ? getSupabaseWriteClient() : supabase;
      const { data, error } = await client
        .from('orders')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(200);

      if (error) {
        console.warn('Supabase orders fetch warning:', error.message);
        return;
      }

      const localCached = readLocalJson<Order[]>(LOCAL_ORDERS_KEY) || [];
      const cachedById = new Map(localCached.map((o) => [o.id, o]));
      const rows = Array.isArray(data) ? (data as SupabaseOrderRow[]) : [];

      const merged = rows
        .map((r) => mapSupabaseRowToOrder(r, cachedById.get(String(r.id))))
        .filter((o) => !isDeletedStuckOrder(o))
        .map(normalizeLegacyOrder);

      // Include any local-only recent orders not yet returned (e.g. if RLS restricts SELECT)
      const seenIds = new Set(merged.map((o) => o.id));
      localCached.forEach((cachedOrder) => {
        if (!seenIds.has(cachedOrder.id) && !isDeletedStuckOrder(cachedOrder)) {
          merged.push(normalizeLegacyOrder(cachedOrder));
        }
      });

      const filtered = isAdmin
        ? merged
        : user && user.emailVerified
        ? merged.filter(
            (o) =>
              o.userId === user.uid ||
              (user.email && o.customerEmail?.toLowerCase() === user.email.toLowerCase())
          )
        : [];

      setSupabaseOrders(filtered);
    } catch {
      // Keep local backup orders
    }
  }, [isAdmin, user]);

  useEffect(() => {
    void fetchOrdersFromSupabase();

    if (!isAdmin) {
      setAdminNotifications([]);
      return;
    }

    void fetchAdminNotifications();

    let notifChannel: ReturnType<typeof supabase.channel> | null = null;
    let ordersChannel: ReturnType<typeof supabase.channel> | null = null;
    try {
      notifChannel = supabase
        .channel('public:notifications')
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'notifications' },
          (payload) => {
            if (payload.eventType === 'INSERT' && payload.new) {
              const row = payload.new as SupabaseNotificationRow;
              const dedupeKey = String(row.order_id || row.id || '');
              if (dedupeKey && !toastedOrderNotificationsRef.current.has(dedupeKey)) {
                toastedOrderNotificationsRef.current.add(dedupeKey);
                showToast('New Order Received', 'info');
              }
            }
            void fetchAdminNotifications();
          }
        )
        .subscribe();

      ordersChannel = supabase
        .channel('public:orders')
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table: 'orders' },
          (payload) => {
            if (payload.eventType === 'INSERT' && payload.new) {
              const row = payload.new as SupabaseOrderRow;
              const dedupeKey = String(row.id || '');
              if (dedupeKey && !toastedOrderNotificationsRef.current.has(dedupeKey)) {
                toastedOrderNotificationsRef.current.add(dedupeKey);
                showToast('New Order Received', 'info');
              }
            }
            void fetchOrdersFromSupabase();
          }
        )
        .subscribe();
    } catch {
      // Realtime optional
    }

    return () => {
      if (notifChannel) void supabase.removeChannel(notifChannel);
      if (ordersChannel) void supabase.removeChannel(ordersChannel);
    };
  }, [isAdmin, fetchAdminNotifications, fetchOrdersFromSupabase, showToast]);

  // Auth Methods (Supabase Auth)
  const formatAuthErrorMessage = useCallback((err: unknown, fallback: string): string => {
    const raw = err instanceof Error ? err.message : fallback;
    if (/invalid api key/i.test(raw)) {
      console.error(
        `${SUPABASE_CONFIG_ERROR_MESSAGE}: Supabase Auth rejected VITE_SUPABASE_ANON_KEY.`
      );
      return SUPABASE_CONFIG_ERROR_MESSAGE;
    }
    return raw || fallback;
  }, []);

  const signInWithGoogle = useCallback(async () => {
    if (!IS_SUPABASE_CONFIG_VALID) {
      console.error(`${SUPABASE_CONFIG_ERROR_MESSAGE}: Invalid or missing VITE_SUPABASE_ANON_KEY.`);
      showToast(SUPABASE_CONFIG_ERROR_MESSAGE, 'error');
      throw new Error(SUPABASE_CONFIG_ERROR_MESSAGE);
    }
    try {
      const redirectTo =
        typeof window !== 'undefined' ? `${window.location.origin}/account` : undefined;
      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: redirectTo ? { redirectTo } : undefined,
      });
      if (error) throw error;
    } catch (err) {
      const msg = formatAuthErrorMessage(err, 'Google Sign-In failed');
      showToast(msg, 'error');
      throw new Error(msg);
    }
  }, [formatAuthErrorMessage, showToast]);

  const signInWithEmail = useCallback(
    async (email: string, password: string) => {
      if (!IS_SUPABASE_CONFIG_VALID) {
        console.error(`${SUPABASE_CONFIG_ERROR_MESSAGE}: Invalid or missing VITE_SUPABASE_ANON_KEY.`);
        showToast(SUPABASE_CONFIG_ERROR_MESSAGE, 'error');
        throw new Error(SUPABASE_CONFIG_ERROR_MESSAGE);
      }
      try {
        const { data, error } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (error) throw error;
        const mapped = mapSupabaseAuthUser(data.user);
        setUser(mapped);
        setShowWelcomeModal(true);
        showToast('Welcome back!', 'success');
      } catch (err) {
        const msg = formatAuthErrorMessage(err, 'Email sign-in failed');
        showToast(msg, 'error');
        throw new Error(msg);
      }
    },
    [formatAuthErrorMessage, showToast]
  );

  const signUpWithEmail = useCallback(
    async (name: string, email: string, password: string) => {
      if (!IS_SUPABASE_CONFIG_VALID) {
        console.error(`${SUPABASE_CONFIG_ERROR_MESSAGE}: Invalid or missing VITE_SUPABASE_ANON_KEY.`);
        showToast(SUPABASE_CONFIG_ERROR_MESSAGE, 'error');
        throw new Error(SUPABASE_CONFIG_ERROR_MESSAGE);
      }
      try {
        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            data: { full_name: name.trim() },
            emailRedirectTo:
              typeof window !== 'undefined' ? `${window.location.origin}/account` : undefined,
          },
        });
        if (error) throw error;
        const mapped = mapSupabaseAuthUser(data.user);
        setUser(mapped);
        setShowWelcomeModal(true);
        showToast(
          data.session
            ? 'Account created! Welcome to House of Omotuns.'
            : 'Account created! Please check your email to verify your account.',
          'info'
        );
      } catch (err) {
        const msg = formatAuthErrorMessage(err, 'Sign-up failed');
        showToast(msg, 'error');
        throw new Error(msg);
      }
    },
    [formatAuthErrorMessage, showToast]
  );

  const resendVerificationEmail = useCallback(async () => {
    if (!user?.email) return;
    if (!IS_SUPABASE_CONFIG_VALID) {
      console.error(`${SUPABASE_CONFIG_ERROR_MESSAGE}: Invalid or missing VITE_SUPABASE_ANON_KEY.`);
      showToast(SUPABASE_CONFIG_ERROR_MESSAGE, 'error');
      return;
    }
    const { error } = await supabase.auth.resend({
      type: 'signup',
      email: user.email,
    });
    if (error) {
      showToast(formatAuthErrorMessage(error, 'Could not resend verification email.'), 'error');
      return;
    }
    showToast('Verification email sent. Please check your inbox.', 'info');
  }, [user, formatAuthErrorMessage, showToast]);

  const logout = useCallback(async () => {
    await supabase.auth.signOut();
    setUser(null);
    setUserProfile(null);
    setRoute((prev) => (prev === 'admin' ? 'home' : prev));
    showToast('Signed out', 'info');
  }, [showToast]);

  const syncCartAndWishlistToSupabase = useCallback(
    async (nextCart: CartItem[], nextWishlist: string[]) => {
      if (!user || !user.emailVerified || userProfilesMissingRef.current) return;
      try {
        const { error } = await supabase
          .from('user_profiles')
          .upsert(
            {
              uid: user.uid,
              email: user.email || '',
              display_name: userProfile?.displayName || user.displayName || 'Shopper',
              cart_items: nextCart,
              wishlist_ids: nextWishlist,
              updated_at: new Date().toISOString(),
            },
            { onConflict: 'uid' }
          );
        if (error && isTableMissingError(error)) {
          userProfilesMissingRef.current = true;
        }
      } catch {
        // Non-fatal; localStorage always preserves cart & wishlist
      }
    },
    [user, userProfile?.displayName]
  );

  const saveUserProfile = useCallback(
    async (updates: Partial<UserProfile>) => {
      if (!user || !user.emailVerified) {
        showToast('Please verify and sign in to save profile details.', 'error');
        return;
      }
      const nextProfile: UserProfile = {
        uid: user.uid,
        email: user.email || '',
        displayName:
          updates.displayName ?? userProfile?.displayName ?? user.displayName ?? 'Customer',
        phone: updates.phone ?? userProfile?.phone ?? '',
        defaultAddress: updates.defaultAddress ?? userProfile?.defaultAddress ?? '',
        defaultCity: updates.defaultCity ?? userProfile?.defaultCity ?? '',
        defaultState: updates.defaultState ?? userProfile?.defaultState ?? 'Lagos',
        role: isAdmin ? 'admin' : 'customer',
      };
      setUserProfile(nextProfile);

      try {
        await supabase.auth.updateUser({ data: { full_name: nextProfile.displayName } });
        if (!userProfilesMissingRef.current) {
          const { error } = await supabase.from('user_profiles').upsert(
            {
              uid: nextProfile.uid,
              email: nextProfile.email,
              display_name: nextProfile.displayName,
              phone: nextProfile.phone,
              default_address: nextProfile.defaultAddress,
              default_city: nextProfile.defaultCity,
              default_state: nextProfile.defaultState,
              role: nextProfile.role,
              updated_at: new Date().toISOString(),
            },
            { onConflict: 'uid' }
          );
          if (error && isTableMissingError(error)) {
            userProfilesMissingRef.current = true;
          }
        }
      } catch {
        // Non-fatal
      }
      showToast('Profile saved', 'success');
    },
    [user, userProfile, isAdmin, showToast]
  );

  // Cart & Wishlist
  const addToCart = useCallback(
    async (product: Product, size: string, color: string, quantity = 1) => {
      const totalStock = getProductTotalStock(product);
      if (totalStock <= 0) {
        showToast('This item is currently sold out.', 'error');
        return;
      }

      const usesVariants = hasColorVariants(product);
      if (usesVariants && !color.trim()) {
        showToast('Please select a color', 'error');
        return;
      }

      const availStock = getVariantAvailableStock(product, color, size);
      if (availStock <= 0) {
        showToast(color ? `${color} is sold out.` : 'This item is currently sold out.', 'error');
        return;
      }

      const matchedVariant = findColorVariant(product, color);
      const usesPerColorSizeStock = Boolean(
        matchedVariant?.sizeStocks && matchedVariant.sizeStocks.length > 0
      );
      const alreadyInCart = cart
        .filter((c) => {
          if (c.productId !== product.id) return false;
          if (!usesVariants) return true;
          const sameColor = c.color.trim().toLowerCase() === color.trim().toLowerCase();
          if (!sameColor) return false;
          if (usesPerColorSizeStock) {
            return c.size.trim().toLowerCase() === size.trim().toLowerCase();
          }
          return true;
        })
        .reduce((sum, c) => sum + c.quantity, 0);

      if (alreadyInCart + quantity > availStock) {
        const remaining = Math.max(0, availStock - alreadyInCart);
        const colorLabel = color ? ` ${color}` : '';
        showToast(
          remaining === 0
            ? `Only ${availStock}${colorLabel} left (already in your bag)`
            : `Only ${availStock}${colorLabel} left`,
          'error'
        );
        return;
      }

      const itemId = sanitizeId(`${product.id}_${size}_${color}`);
      const existingItem = cart.find((c) => c.id === itemId);
      const nextQty = Math.min(99, (existingItem?.quantity || 0) + quantity);
      const variantPrice = getVariantEffectivePrice(product, color);
      const variantImg = getVariantDisplayImage(product, color);
      const newItem: CartItem = {
        id: itemId,
        productId: product.id,
        name: product.name,
        image: variantImg || product.images[0] || '',
        price: variantPrice,
        size,
        color,
        quantity: nextQty,
      };
      const idx = rawCart.findIndex((c) => c.id === itemId);
      const nextCart =
        idx >= 0 ? rawCart.map((c, i) => (i === idx ? newItem : c)) : [...rawCart, newItem];
      setRawCart(nextCart);
      showToast(`${product.name}${color ? ` (${color})` : ''} added to bag`, 'success');
      void syncCartAndWishlistToSupabase(nextCart, wishlistIds);
    },
    [cart, rawCart, wishlistIds, showToast, syncCartAndWishlistToSupabase]
  );

  const updateCartQuantity = useCallback(
    async (itemId: string, quantity: number) => {
      if (quantity <= 0) {
        const nextCart = rawCart.filter((c) => c.id !== itemId);
        setRawCart(nextCart);
        void syncCartAndWishlistToSupabase(nextCart, wishlistIds);
        return;
      }
      const target = cart.find((c) => c.id === itemId);
      if (!target) return;

      const liveProduct = products.find((p) => p.id === target.productId);
      if (liveProduct && quantity > target.quantity) {
        const availStock = getVariantAvailableStock(liveProduct, target.color, target.size);
        const usesVariants = hasColorVariants(liveProduct);
        const matchedVariant = findColorVariant(liveProduct, target.color);
        const usesPerColorSizeStock = Boolean(
          matchedVariant?.sizeStocks && matchedVariant.sizeStocks.length > 0
        );
        const otherQtySameBucket = cart
          .filter((c) => {
            if (c.id === itemId || c.productId !== target.productId) return false;
            if (!usesVariants) return true;
            if (c.color.trim().toLowerCase() !== target.color.trim().toLowerCase()) return false;
            if (usesPerColorSizeStock) {
              return c.size.trim().toLowerCase() === target.size.trim().toLowerCase();
            }
            return true;
          })
          .reduce((sum, c) => sum + c.quantity, 0);

        if (otherQtySameBucket + quantity > availStock) {
          const colorLabel = target.color ? ` ${target.color}` : '';
          showToast(`Only ${availStock}${colorLabel} left`, 'error');
          return;
        }
      }

      const clamped = Math.min(99, quantity);
      const nextCart = rawCart.map((c) => (c.id === itemId ? { ...c, quantity: clamped } : c));
      setRawCart(nextCart);
      void syncCartAndWishlistToSupabase(nextCart, wishlistIds);
    },
    [cart, rawCart, wishlistIds, products, showToast, syncCartAndWishlistToSupabase]
  );

  const removeFromCart = useCallback(
    async (itemId: string) => {
      const nextCart = rawCart.filter((c) => c.id !== itemId);
      setRawCart(nextCart);
      showToast('Removed from bag', 'info');
      void syncCartAndWishlistToSupabase(nextCart, wishlistIds);
    },
    [rawCart, wishlistIds, showToast, syncCartAndWishlistToSupabase]
  );

  const clearCart = useCallback(async () => {
    setRawCart([]);
    void syncCartAndWishlistToSupabase([], wishlistIds);
  }, [wishlistIds, syncCartAndWishlistToSupabase]);

  const toggleWishlist = useCallback(
    async (productId: string) => {
      const exists = wishlistIds.includes(productId);
      const nextWishlist = exists
        ? wishlistIds.filter((id) => id !== productId)
        : [...wishlistIds, productId];
      setWishlistIds(nextWishlist);
      showToast(exists ? 'Removed from wishlist' : 'Saved to wishlist', 'info');
      void syncCartAndWishlistToSupabase(rawCart, nextWishlist);
    },
    [wishlistIds, rawCart, showToast, syncCartAndWishlistToSupabase]
  );

  const calculateWaybillFee = useCallback((method: DeliveryMethod): number => {
    return method === 'Waybill (outside Ogun State)' ? 500 : 0;
  }, []);

  const calculateDeliveryFee = useCallback(
    (subtotal: number, state: string, method: DeliveryMethod): number => {
      if (method === 'Pick up in store' || method === 'Pickup') return 0;
      if (subtotal >= settings.freeDeliveryThreshold) return 0;
      if (method === 'Ifo / Sango Delivery') {
        return state === 'Ogun' || state === 'Lagos'
          ? settings.lagosDeliveryFee
          : settings.interstateDeliveryFee;
      }
      return state === 'Lagos' ? settings.lagosDeliveryFee : settings.interstateDeliveryFee;
    },
    [settings]
  );

  const cartCount = useMemo(() => cart.reduce((acc, item) => acc + item.quantity, 0), [cart]);
  const cartSubtotal = useMemo(() => cart.reduce((acc, item) => acc + item.price * item.quantity, 0), [cart]);

  const orders = useMemo<Order[]>(
    () => supabaseOrders.filter((o) => !isDeletedStuckOrder(o)).map(normalizeLegacyOrder),
    [supabaseOrders]
  );

  const persistLocalOrderBackup = useCallback((order: Order) => {
    writeLocalJson(LOCAL_LAST_ORDER_KEY, order);
    const existing = readLocalJson<Order[]>(LOCAL_ORDERS_KEY) || [];
    const nextList = [order, ...existing.filter((o) => o.id !== order.id)].slice(0, 100);
    writeLocalJson(LOCAL_ORDERS_KEY, nextList);
  }, []);

  const applyOrderStockChange = useCallback(
    async (orderItems: OrderItem[], direction: 'deduct' | 'restore') => {
      const affectedProductIds = Array.from(new Set(orderItems.map((i) => i.productId)));
      const writeClient = getSupabaseWriteClient();
      for (const productId of affectedProductIds) {
        const currentProduct = products.find((p) => p.id === productId);
        if (!currentProduct) continue;
        const updatedProduct = adjustProductStockForOrderItems(
          currentProduct,
          orderItems,
          direction
        );

        setSupabaseProducts((prev) =>
          prev.map((p) => (p.id === productId ? updatedProduct : p))
        );
        try {
          const { error } = await writeClient
            .from('products')
            .update({ stock: updatedProduct.stock })
            .eq('id', productId);
          if (error) {
            console.error(`Failed to sync ${direction} stock for product ${productId}:`, error);
          }
        } catch (error) {
          console.error(`Failed to sync ${direction} stock for product ${productId}:`, error);
        }
      }
    },
    [products]
  );

  const placeBankTransferOrder = useCallback(
    async (payload: {
      customerName: string;
      customerEmail: string;
      customerPhone: string;
      address: string;
      city: string;
      state: string;
      deliveryMethod: DeliveryMethod;
      recipientIsMe: boolean;
      recipientName?: string;
      recipientPhone?: string;
      orderNote?: string;
      receiptImage: string;
    }): Promise<Order> => {
      if (cart.length === 0) {
        throw new Error('Your shopping bag is empty.');
      }
      if (cartSubtotal < 1000) {
        throw new Error('Minimum order value is ₦1,000');
      }
      if (!payload.receiptImage || payload.receiptImage.startsWith('blob:')) {
        throw new Error('Please upload your payment receipt image or PDF before placing your order.');
      }

      const bucketTotals = new Map<string, { qty: number; product: Product; color: string; size: string }>();
      for (const item of cart) {
        const liveProduct = products.find((p) => p.id === item.productId);
        if (!liveProduct) continue;
        const usesVariants = hasColorVariants(liveProduct);
        const variant = findColorVariant(liveProduct, item.color);
        const usesSizeStocks = Boolean(variant?.sizeStocks && variant.sizeStocks.length > 0);
        const key = usesVariants
          ? usesSizeStocks
            ? `${liveProduct.id}::${item.color.toLowerCase()}::${item.size.toLowerCase()}`
            : `${liveProduct.id}::${item.color.toLowerCase()}`
          : liveProduct.id;
        const prev = bucketTotals.get(key);
        bucketTotals.set(key, {
          qty: (prev?.qty || 0) + item.quantity,
          product: liveProduct,
          color: item.color,
          size: item.size,
        });
      }
      for (const entry of bucketTotals.values()) {
        const avail = getVariantAvailableStock(entry.product, entry.color, entry.size);
        if (entry.qty > avail) {
          const colorPart = hasColorVariants(entry.product) && entry.color ? ` ${entry.color}` : '';
          throw new Error(
            avail <= 0
              ? `${entry.product.name}${colorPart ? ` (${entry.color})` : ''} is now sold out.`
              : `Only ${avail}${colorPart} left for ${entry.product.name}.`
          );
        }
      }

      const subtotal = cartSubtotal;
      const isPickup =
        payload.deliveryMethod === 'Pick up in store' || payload.deliveryMethod === 'Pickup';
      const deliveryFee = calculateDeliveryFee(subtotal, payload.state, payload.deliveryMethod);
      const waybillFee = calculateWaybillFee(payload.deliveryMethod);
      const total = subtotal + deliveryFee + waybillFee;
      const orderId =
        typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
          ? crypto.randomUUID()
          : sanitizeId(`ord_${Date.now()}_${Math.floor(Math.random() * 9000 + 1000)}`);
      const orderNumber = `HOO-${new Date().getFullYear()}-${String(Math.floor(1000 + Math.random() * 9000))}`;
      const nowIso = new Date().toISOString();
      const ownerId = user && user.emailVerified ? user.uid : 'guest';

      const cleanItems: OrderItem[] = cart.slice(0, 50).map((item) => ({
        productId: item.productId,
        name: item.name,
        image: item.image,
        price: item.price,
        size: item.size,
        color: item.color,
        quantity: item.quantity,
      }));

      // Strip image/base64/id/description when saving to Supabase orders table so emails stay clean
      const dbOrderItems = cart.slice(0, 50).map((i) => ({
        name: String(i.name || '').trim().slice(0, 120),
        price: Math.max(0, Number(i.price) || 0),
        quantity: Math.max(1, Math.floor(Number(i.quantity) || 1)),
        size: String(i.size || 'Standard').trim() || 'Standard',
        color: String(i.color || '').trim(),
      }));

      const streetAddress = (
        isPickup
          ? normalizeStorePickupAddress(settings.pickupAddress)
          : payload.address.trim()
      ).slice(0, 300);
      const cityValue = (isPickup ? 'Ojokoro' : payload.city.trim()).slice(0, 80);
      const stateValue = (isPickup ? 'Lagos' : payload.state).slice(0, 80);
      const fullCustomerAddress = (
        isPickup
          ? `Pickup: ${streetAddress}`
          : [streetAddress, cityValue, stateValue].filter(Boolean).join(', ')
      ).slice(0, 400);

      const savedOrder: Order = {
        id: orderId,
        orderNumber: orderNumber.slice(0, 40),
        userId: ownerId,
        customerName: payload.customerName.trim().slice(0, 100),
        customerEmail: payload.customerEmail.trim().slice(0, 120),
        customerPhone: payload.customerPhone.trim().slice(0, 30),
        address: streetAddress,
        city: cityValue,
        state: stateValue,
        deliveryMethod: payload.deliveryMethod,
        paymentMethod: 'Bank Transfer',
        paymentStatus: 'Awaiting Verification',
        status: 'Awaiting Verification',
        items: cleanItems,
        subtotal,
        deliveryFee,
        waybillFee,
        total,
        recipientIsMe: payload.recipientIsMe,
        ...(payload.recipientIsMe === false && payload.recipientName
          ? { recipientName: payload.recipientName.trim().slice(0, 100) }
          : {}),
        ...(payload.recipientIsMe === false && payload.recipientPhone
          ? { recipientPhone: payload.recipientPhone.trim().slice(0, 30) }
          : {}),
        ...(payload.orderNote?.trim() ? { orderNote: payload.orderNote.trim().slice(0, 500) } : {}),
        receiptImage: payload.receiptImage.slice(0, 850000),
        stockState: 'deducted',
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      const extendedRow = {
        id: savedOrder.id,
        order_number: savedOrder.orderNumber,
        user_id: savedOrder.userId,
        customer_name: savedOrder.customerName,
        customer_email: savedOrder.customerEmail,
        customer_phone: savedOrder.customerPhone,
        phone: savedOrder.customerPhone,
        customer_address: fullCustomerAddress,
        customer_city: cityValue,
        address: savedOrder.address,
        city: savedOrder.city,
        state: savedOrder.state,
        delivery_method: savedOrder.deliveryMethod,
        payment_method: savedOrder.paymentMethod,
        payment_status: savedOrder.paymentStatus,
        status: savedOrder.status,
        items: dbOrderItems,
        subtotal: savedOrder.subtotal,
        delivery_fee: savedOrder.deliveryFee,
        waybill_fee: savedOrder.waybillFee || 0,
        total: savedOrder.total,
        recipient_is_me: savedOrder.recipientIsMe,
        recipient_name: savedOrder.recipientName || '',
        recipient_phone: savedOrder.recipientPhone || '',
        order_note: savedOrder.orderNote || '',
        receipt_image: savedOrder.receiptImage || '',
        stock_state: 'deducted',
        created_at: nowIso,
        updated_at: nowIso,
      };

      const coreOrderRow = {
        id: savedOrder.id,
        customer_name: `${savedOrder.customerName} (${savedOrder.orderNumber})`.slice(0, 120),
        customer_email: savedOrder.customerEmail,
        phone: savedOrder.customerPhone,
        customer_address: fullCustomerAddress,
        customer_city: cityValue,
        items: dbOrderItems,
        total: savedOrder.total,
        status: savedOrder.status,
        created_at: nowIso,
      };

      let { data: insertedOrderRow, error: insertError } = await supabase
        .from('orders')
        .insert(extendedRow)
        .select('id')
        .maybeSingle();

      if (insertError && isColumnMissingError(insertError)) {
        const retryRes = await supabase
          .from('orders')
          .insert(coreOrderRow)
          .select('id')
          .maybeSingle();
        insertedOrderRow = retryRes.data;
        insertError = retryRes.error;
      }

      // If SELECT policy blocks RETURNING for guests on INSERT, retry plain INSERT without .select()
      if (
        insertError &&
        (String((insertError as { code?: string }).code || '') === '42501' ||
          /row-level security/i.test(String(insertError.message || '')))
      ) {
        const plainRes = await supabase.from('orders').insert(coreOrderRow);
        insertError = plainRes.error;
        insertedOrderRow = plainRes.error ? null : { id: savedOrder.id };
      }

      if (insertError) {
        console.log('Supabase order insert error:', insertError);
      }

      const insertedOrderId = String(insertedOrderRow?.id || savedOrder.id);
      const newOrder: Order =
        insertedOrderId !== savedOrder.id
          ? { ...savedOrder, id: insertedOrderId }
          : savedOrder;

      setLastOrder(newOrder);
      setSupabaseOrders((prev) => [
        newOrder,
        ...prev.filter((o) => o.id !== newOrder.id),
      ]);
      persistLocalOrderBackup(newOrder);

      await applyOrderStockChange(newOrder.items, 'deduct');
      await clearCart();

      // 1. Insert in-app notification row into Supabase `notifications` table (never blocks order)
      const formattedTotal = Number(newOrder.total || 0).toLocaleString('en-NG');
      const notifId =
        typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
          ? crypto.randomUUID()
          : `notif_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
      const notificationRow = {
        id: notifId,
        title: `New Order #${newOrder.orderNumber}`,
        message: `New Order from ${newOrder.customerName} - ₦${formattedTotal}`,
        type: 'new_order',
        order_id: newOrder.id,
        is_read: false,
      };
      void (async () => {
        try {
          const { error: notifError } = await supabase
            .from('notifications')
            .insert(notificationRow);
          if (notifError) {
            console.log('Notification insert error:', notifError);
          } else if (isAdmin) {
            void fetchAdminNotifications();
          }
        } catch (notifErr) {
          console.log('Notification insert error:', notifErr);
        }
      })();

      // 2. After order is successfully inserted into Supabase orders table,
      // call send-order-email with ONLY order_id (works for both logged-in and guest checkout)
      if (!insertError) {
        try {
          const invokePromise = supabase.functions.invoke('send-order-email', {
            body: { order_id: newOrder.id },
          });
          const timeoutPromise = new Promise<{ error: null }>((resolve) =>
            setTimeout(() => resolve({ error: null }), 5000)
          );
          const result = await Promise.race([invokePromise, timeoutPromise]);
          if (result && 'error' in result && result.error) {
            console.log('send-order-email error:', result.error);
          }
        } catch (emailErr) {
          console.log('send-order-email error:', emailErr);
        }
      }

      return newOrder;
    },
    [
      user,
      isAdmin,
      cart,
      products,
      cartSubtotal,
      calculateDeliveryFee,
      calculateWaybillFee,
      settings.pickupAddress,
      persistLocalOrderBackup,
      applyOrderStockChange,
      clearCart,
      fetchAdminNotifications,
    ]
  );

  const sendOrderConfirmationEmail = useCallback(
    async (order: Order, options?: { copyAndOpenMail?: boolean }) => {
      const res = await dispatchOrderConfirmationEmail(order);
      if (options?.copyAndOpenMail) {
        try {
          if (navigator.clipboard?.writeText) {
            await navigator.clipboard.writeText(res.body);
          }
        } catch {
          // ignore clipboard errors
        }
        window.location.href = res.mailtoHref;
        showToast(`Order confirmation email prepared & copied for ${order.customerEmail}`, 'success');
      } else {
        showToast(`Order confirmation ready for ${order.customerEmail}`, 'info');
      }
    },
    [showToast]
  );

  const lookupOrderForTracking = useCallback(
    async (code: string, email?: string): Promise<Order | null> => {
      const cleanCode = code.trim();
      if (!cleanCode) return null;
      if (isDeletedStuckOrder({ orderNumber: cleanCode, id: cleanCode })) {
        return null;
      }
      const cleanEmail = (email || user?.email || '').trim().toLowerCase();

      const fromMemory = orders.find((o) => {
        if (isDeletedStuckOrder(o)) return false;
        if (!matchesOrderReferenceOrId(o, cleanCode)) return false;
        if (isAdmin || (user && o.userId === user.uid)) return true;
        return cleanEmail ? o.customerEmail.toLowerCase() === cleanEmail : true;
      });
      if (fromMemory) return normalizeLegacyOrder(fromMemory);

      try {
        const localBackup = readLocalJson<Order[]>(LOCAL_ORDERS_KEY) || [];
        const localById = new Map(localBackup.map((o) => [o.id, o]));
        const fromLocal = localBackup.find(
          (o) =>
            !isDeletedStuckOrder(o) &&
            matchesOrderReferenceOrId(o, cleanCode) &&
            (isAdmin || !cleanEmail || o.customerEmail.toLowerCase() === cleanEmail)
        );
        if (fromLocal) return normalizeLegacyOrder(fromLocal);

        const { data, error } = await supabase
          .from('orders')
          .select('*')
          .order('created_at', { ascending: false })
          .limit(200);

        if (!error && Array.isArray(data)) {
          for (const rawRow of data as SupabaseOrderRow[]) {
            const mapped = mapSupabaseRowToOrder(rawRow, localById.get(String(rawRow.id)));
            if (isDeletedStuckOrder(mapped)) continue;
            if (!matchesOrderReferenceOrId(mapped, cleanCode)) continue;
            if (
              isAdmin ||
              !cleanEmail ||
              !mapped.customerEmail ||
              mapped.customerEmail.toLowerCase() === cleanEmail
            ) {
              return normalizeLegacyOrder(mapped);
            }
          }
        }
      } catch {
        // Ignore network errors during tracking lookup
      }

      return null;
    },
    [orders, isAdmin, user]
  );

  const submitReview = useCallback(
    async (productId: string, rating: number, comment: string) => {
      if (!user || !user.emailVerified) {
        showToast('Please sign in with a verified account to leave a review.', 'error');
        return;
      }
      const cleanComment = comment.trim().slice(0, 1000);
      if (cleanComment.length < 2) {
        showToast('Please write a short comment before posting your review.', 'error');
        return;
      }
      const clampedRating = Math.min(5, Math.max(1, Math.round(Number(rating) || 5)));
      const reviewId = sanitizeId(`rev_${Date.now()}_${user.uid.slice(0, 6)}`);
      const hasPurchased = orders.some(
        (o) => o.userId === user.uid && o.items.some((item) => item.productId === productId)
      );
      const nowIso = new Date().toISOString();

      const newReview: Review = {
        id: reviewId,
        productId: sanitizeId(productId),
        userId: user.uid,
        userName: (userProfile?.displayName || user.displayName || 'Omotuns Shopper').slice(0, 80),
        rating: clampedRating,
        comment: cleanComment,
        verifiedPurchase: hasPurchased,
        status: 'published',
        createdAt: nowIso,
      };

      try {
        const writeClient = getSupabaseWriteClient();
        const { error } = await writeClient.from('reviews').insert({
          id: newReview.id,
          product_id: newReview.productId,
          user_id: newReview.userId,
          user_name: newReview.userName,
          rating: newReview.rating,
          comment: newReview.comment,
          verified_purchase: newReview.verifiedPurchase,
          status: 'published',
          created_at: nowIso,
        });
        if (error) {
          throw new Error(error.message || 'Could not save review.');
        }

        setReviews((prev) => {
          const next = [newReview, ...prev.filter((r) => r.id !== reviewId)];
          writeLocalJson(LOCAL_REVIEWS_KEY, next);
          return next;
        });
        showToast('Thank you! Your review has been posted.', 'success');
      } catch (err) {
        showToast(
          err instanceof Error ? err.message : 'Could not post review right now.',
          'error'
        );
      }
    },
    [user, userProfile, orders, showToast]
  );

  const moderateReview = useCallback(
    async (reviewId: string, updates: { status?: ReviewStatus; adminReply?: string }) => {
      if (!isAdmin) {
        showToast('Only the store admin can moderate reviews.', 'error');
        return;
      }
      const target = reviews.find((r) => r.id === reviewId);
      const nextStatus: ReviewStatus = updates.status ?? target?.status ?? 'published';
      const nextReply =
        updates.adminReply !== undefined
          ? updates.adminReply.trim().slice(0, 500)
          : target?.adminReply ?? '';
      const nowIso = new Date().toISOString();

      try {
        const writeClient = getSupabaseWriteClient();
        const { error } = await writeClient
          .from('reviews')
          .update({
            status: nextStatus,
            admin_reply: nextReply,
          })
          .eq('id', reviewId);
        if (error) throw new Error(error.message || 'Could not update review.');

        setReviews((prev) => {
          const next = prev.map((r) =>
            r.id === reviewId
              ? { ...r, status: nextStatus, adminReply: nextReply, updatedAt: nowIso }
              : r
          );
          writeLocalJson(LOCAL_REVIEWS_KEY, next);
          return next;
        });
        if (updates.adminReply !== undefined && updates.status === undefined) {
          showToast(nextReply ? 'Admin reply saved.' : 'Admin reply removed.', 'success');
        } else {
          showToast(
            nextStatus === 'hidden'
              ? 'Review hidden from storefront.'
              : 'Review published to storefront.',
            'success'
          );
        }
      } catch (err) {
        showToast(
          err instanceof Error ? err.message : 'Could not update review.',
          'error'
        );
      }
    },
    [isAdmin, reviews, showToast]
  );

  const deleteReview = useCallback(
    async (reviewId: string) => {
      const target = reviews.find((r) => r.id === reviewId);
      const isReviewOwner = Boolean(user && user.emailVerified && target?.userId === user.uid);
      if (!isAdmin && !isReviewOwner) {
        showToast('You do not have permission to delete this review.', 'error');
        return;
      }
      try {
        const writeClient = getSupabaseWriteClient();
        const { error } = await writeClient.from('reviews').delete().eq('id', reviewId);
        if (error) throw new Error(error.message || 'Could not delete review.');

        setReviews((prev) => {
          const next = prev.filter((r) => r.id !== reviewId);
          writeLocalJson(LOCAL_REVIEWS_KEY, next);
          return next;
        });
        showToast('Review deleted.', 'info');
      } catch (err) {
        showToast(
          err instanceof Error ? err.message : 'Could not delete review.',
          'error'
        );
      }
    },
    [isAdmin, user, reviews, showToast]
  );

  // Admin Operations (Products -> Supabase)
  const saveProduct = useCallback(
    async (product: Omit<Product, 'createdAt' | 'updatedAt'>, isNew: boolean) => {
      if (!isAdmin) {
        showToast('Only the store admin can add or edit products.', 'error');
        throw new Error('Unauthorized: Only admin can add or edit products.');
      }
      const id = sanitizeId(product.id || `prod_${Date.now()}`);
      const normalizedVariants = normalizeColorVariants(product.colorVariants);
      const computedColors =
        normalizedVariants.length > 0
          ? normalizedVariants.map((v) => v.name.slice(0, 40))
          : product.colors.slice(0, 30);
      const computedStock =
        normalizedVariants.length > 0
          ? normalizedVariants.reduce((sum, v) => sum + v.stock, 0)
          : Math.max(0, Number(product.stock) || 0);

      const cleanImages = product.images
        .filter((img): img is string => typeof img === 'string' && img.trim().length > 0)
        .slice(0, 8);
      const categoriesList = normalizeCategoryList(product.categories, product.category);
      const categoryCsv = categoriesList.join(', ');

      const baseFields = {
        name: product.name.trim().slice(0, 120),
        category: categoriesList[0],
        categories: categoriesList,
        price: Math.max(0, Number(product.price) || 0),
        oldPrice: Math.max(0, Number(product.oldPrice || product.price) || 0),
        stock: computedStock,
        sizes: product.sizes.slice(0, 12),
        colors: computedColors.slice(0, 30),
        colorVariants: normalizedVariants.slice(0, 30),
        images: cleanImages,
        videoUrl: (product.videoUrl || '').trim().slice(0, 500),
        description: product.description.trim().slice(0, 2500),
        isFlashSale: Boolean(product.isFlashSale) || categoriesList.includes('Flash Deals'),
        isTrending: Boolean(product.isTrending),
        isBestSeller: Boolean(product.isBestSeller),
        isNewArrival: Boolean(product.isNewArrival) || categoriesList.includes('New Arrivals'),
        isVisible: Boolean(product.isVisible),
        ratingAvg: Math.min(5, Math.max(0, Number(product.ratingAvg ?? 5))),
        reviewCount: Math.max(0, Number(product.reviewCount ?? 0)),
      };

      const totalImageBytes =
        baseFields.images.reduce((sum, img) => sum + img.length, 0) +
        baseFields.colorVariants.reduce(
          (sum, v) => sum + (v.image?.length || 0) + (v.swatchImage?.length || 0),
          0
        );
      if (totalImageBytes > 3000000) {
        showToast('Combined photo size is too large — please remove a photo or use smaller images.', 'error');
        throw new Error('Product payload is too large.');
      }

      const nowIso = new Date().toISOString();
      const existsInSupabase = supabaseProducts.some((p) => p.id === id);
      const baseSupabasePayload = {
        id,
        name: baseFields.name,
        price: baseFields.price,
        description: baseFields.description,
        image_url: baseFields.images[0] || '',
        images: baseFields.images,
        video_url: baseFields.videoUrl,
        category: categoryCsv,
        stock: baseFields.stock,
        is_active: baseFields.isVisible,
      };

      try {
        const writeClient = getSupabaseWriteClient();
        const tryCategoriesCol = productsCategoriesColRef.current !== false;
        const upsertPayload: Record<string, unknown> = tryCategoriesCol
          ? { ...baseSupabasePayload, categories: categoriesList }
          : baseSupabasePayload;
        let { error } = await writeClient
          .from('products')
          .upsert(upsertPayload, { onConflict: 'id' });

        if (
          error &&
          tryCategoriesCol &&
          String((error as { code?: string }).code || '') === '42703'
        ) {
          productsCategoriesColRef.current = false;
          const retryRes = await writeClient
            .from('products')
            .upsert(baseSupabasePayload, { onConflict: 'id' });
          error = retryRes.error;
        } else if (!error && tryCategoriesCol) {
          productsCategoriesColRef.current = true;
        }

        if (error) {
          throw new Error(error.message || 'Could not save product to Supabase.');
        }

        const savedLocal: Product = {
          id,
          ...baseFields,
          createdAt: nowIso,
          updatedAt: nowIso,
        };
        setSupabaseProducts((prev) =>
          existsInSupabase
            ? prev.map((p) => (p.id === id ? { ...p, ...baseFields, updatedAt: nowIso } : p))
            : [savedLocal, ...prev]
        );
        showToast(isNew ? 'Product Added to Store!' : 'Product updated in Supabase', 'success');
      } catch (error) {
        const msg =
          error instanceof Error
            ? error.message
            : 'Could not save product to Supabase. Please check your connection.';
        showToast(msg, 'error');
        throw error instanceof Error ? error : new Error(msg);
      }
    },
    [isAdmin, supabaseProducts, showToast]
  );

  const saveProductsBulk = useCallback(
    async (items: Array<Omit<Product, 'createdAt' | 'updatedAt'>>): Promise<number> => {
      if (!isAdmin) {
        showToast('Only the store admin can add products.', 'error');
        throw new Error('Unauthorized');
      }
      const validItems = items.filter((p) => p.name.trim().length > 0);
      if (validItems.length === 0) return 0;

      const nowIso = new Date().toISOString();
      const baseTs = Date.now();
      const prepared: Product[] = [];
      const basePayloads: Array<{
        id: string;
        name: string;
        price: number;
        description: string;
        image_url: string;
        images: string[];
        video_url: string;
        category: string;
        stock: number;
        is_active: boolean;
      }> = [];
      const extendedPayloads: Array<{
        id: string;
        name: string;
        price: number;
        description: string;
        image_url: string;
        images: string[];
        video_url: string;
        category: string;
        categories: CategoryName[];
        stock: number;
        is_active: boolean;
      }> = [];

      validItems.forEach((product, idx) => {
        const id = sanitizeId(product.id || `prod_${baseTs}_${idx}`);
        const cleanImages = (product.images || [])
          .filter((img): img is string => typeof img === 'string' && img.trim().length > 0)
          .slice(0, 8);
        const images = cleanImages.length > 0 ? cleanImages : [BRAND_LOGO_URL];
        const categoriesList = normalizeCategoryList(product.categories, product.category);
        const categoryCsv = categoriesList.join(', ');
        const price = Math.max(0, Number(product.price) || 0);
        const oldPrice = Math.max(0, Number(product.oldPrice || price) || 0);
        const stock = Math.max(0, Math.floor(Number(product.stock) || 0));
        const name = product.name.trim().slice(0, 120);
        const description = (product.description || '').trim().slice(0, 2500);
        const videoUrl = (product.videoUrl || '').trim().slice(0, 500);
        const isVisible = product.isVisible !== false;

        const baseRow = {
          id,
          name,
          price,
          description,
          image_url: images[0] || '',
          images,
          video_url: videoUrl,
          category: categoryCsv,
          stock,
          is_active: isVisible,
        };
        basePayloads.push(baseRow);
        extendedPayloads.push({
          ...baseRow,
          categories: categoriesList,
        });

        prepared.push({
          id,
          name,
          category: categoriesList[0],
          categories: categoriesList,
          price,
          oldPrice,
          stock,
          sizes: product.sizes?.length ? product.sizes.slice(0, 12) : ['One Size'],
          colors: product.colors?.length ? product.colors.slice(0, 30) : ['Pink'],
          colorVariants: normalizeColorVariants(product.colorVariants).slice(0, 30),
          images,
          videoUrl,
          description,
          isFlashSale: Boolean(product.isFlashSale) || categoriesList.includes('Flash Deals'),
          isTrending: Boolean(product.isTrending ?? true),
          isBestSeller: Boolean(product.isBestSeller),
          isNewArrival: Boolean(product.isNewArrival ?? true) || categoriesList.includes('New Arrivals'),
          isVisible,
          ratingAvg: 5,
          reviewCount: 0,
          createdAt: nowIso,
          updatedAt: nowIso,
        });
      });

      const writeClient = getSupabaseWriteClient();
      const BATCH_SIZE = 5;
      let savedCount = 0;

      for (let i = 0; i < basePayloads.length; i += BATCH_SIZE) {
        const tryCategoriesCol = productsCategoriesColRef.current !== false;
        const chunk = tryCategoriesCol
          ? extendedPayloads.slice(i, i + BATCH_SIZE)
          : basePayloads.slice(i, i + BATCH_SIZE);
        let { error } = await writeClient.from('products').upsert(chunk, { onConflict: 'id' });
        if (
          error &&
          tryCategoriesCol &&
          String((error as { code?: string }).code || '') === '42703'
        ) {
          productsCategoriesColRef.current = false;
          const retryRes = await writeClient
            .from('products')
            .upsert(basePayloads.slice(i, i + BATCH_SIZE), { onConflict: 'id' });
          error = retryRes.error;
        } else if (!error && tryCategoriesCol) {
          productsCategoriesColRef.current = true;
        }
        if (error) {
          throw new Error(error.message || 'Could not save products.');
        }
        savedCount += chunk.length;
      }

      setSupabaseProducts((prev) => {
        const existingMap = new Map(prev.map((p) => [p.id, p]));
        prepared.forEach((p) => existingMap.set(p.id, p));
        return [
          ...prepared.filter((p) => !prev.some((old) => old.id === p.id)),
          ...prev.map((old) => existingMap.get(old.id) || old),
        ];
      });

      showToast(`${savedCount} product${savedCount === 1 ? '' : 's'} added to store!`, 'success');
      return savedCount;
    },
    [isAdmin, showToast]
  );

  const quickUpdateProductStock = useCallback(
    async (product: Product, nextColorVariants: ColorVariant[], nextTotalStock: number) => {
      if (!isAdmin) {
        showToast('Only the store admin can edit product stock.', 'error');
        return;
      }
      const normalizedVariants = normalizeColorVariants(nextColorVariants).slice(0, 30);
      const computedStock =
        normalizedVariants.length > 0
          ? normalizedVariants.reduce((sum, v) => sum + v.stock, 0)
          : Math.max(0, Math.floor(Number(nextTotalStock) || 0));
      const computedColors =
        normalizedVariants.length > 0
          ? normalizedVariants.map((v) => v.name.slice(0, 40))
          : product.colors.slice(0, 30);

      try {
        const writeClient = getSupabaseWriteClient();
        const { error } = await writeClient
          .from('products')
          .update({ stock: computedStock })
          .eq('id', product.id);

        if (error) {
          throw new Error(error.message || 'Could not update stock in Supabase.');
        }

        setSupabaseProducts((prev) =>
          prev.map((p) =>
            p.id === product.id
              ? {
                  ...p,
                  stock: computedStock,
                  colors: computedColors,
                  colorVariants: normalizedVariants,
                }
              : p
          )
        );
        showToast(`Stock updated for ${product.name}`, 'success');
      } catch (error) {
        showToast(
          error instanceof Error ? error.message : 'Stock update did not sync to Supabase.',
          'error'
        );
      }
    },
    [isAdmin, showToast]
  );

  const deleteProduct = useCallback(
    async (productId: string) => {
      if (!isAdmin) {
        showToast('Only the store admin can delete products.', 'error');
        return;
      }
      try {
        const writeClient = getSupabaseWriteClient();
        const { error } = await writeClient.from('products').delete().eq('id', productId);

        if (error) {
          throw new Error(error.message || 'Could not delete product from Supabase.');
        }

        setSupabaseProducts((prev) => prev.filter((p) => p.id !== productId));
        setRawCart((prev) => prev.filter((c) => c.productId !== productId));
        setWishlistIds((prev) => prev.filter((id) => id !== productId));
        showToast('Product deleted from Supabase', 'info');
      } catch (error) {
        showToast(
          error instanceof Error ? error.message : 'Could not delete product from Supabase.',
          'error'
        );
      }
    },
    [isAdmin, showToast]
  );

  const toggleProductVisibility = useCallback(
    async (product: Product) => {
      if (!isAdmin) {
        showToast('Only the store admin can update product visibility.', 'error');
        return;
      }
      try {
        const nextActive = !product.isVisible;
        const writeClient = getSupabaseWriteClient();
        const { error } = await writeClient
          .from('products')
          .update({ is_active: nextActive })
          .eq('id', product.id);

        if (error) {
          throw new Error(error.message || 'Could not update product visibility.');
        }

        setSupabaseProducts((prev) =>
          prev.map((p) => (p.id === product.id ? { ...p, isVisible: nextActive } : p))
        );
        showToast(product.isVisible ? 'Product hidden from storefront' : 'Product published', 'info');
      } catch (error) {
        showToast(
          error instanceof Error ? error.message : 'Could not update visibility in Supabase.',
          'error'
        );
      }
    },
    [isAdmin, showToast]
  );

  const saveCategory = useCallback(
    async (category: Category) => {
      if (!isAdmin) return;
      setCategories((prev) => {
        const next = prev.map((c) => (c.id === category.id ? category : c));
        writeLocalJson(LOCAL_CATEGORIES_KEY, next);
        return next;
      });
      try {
        const writeClient = getSupabaseWriteClient();
        const { error } = await writeClient.from('categories').upsert(
          {
            id: category.id,
            name: category.name,
            slug: category.slug,
            image: category.image,
            description: category.description,
            sort_order: category.sortOrder,
            is_visible: category.isVisible,
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'id' }
        );
        if (error && !isTableMissingError(error)) {
          showToast(error.message || 'Could not sync category to Supabase.', 'error');
          return;
        }
        showToast(`${category.name} category updated`, 'success');
      } catch {
        showToast(`${category.name} category updated`, 'success');
      }
    },
    [isAdmin, showToast]
  );

  const saveBanner = useCallback(
    async (nextBanner: Banner) => {
      if (!isAdmin) return;
      const id = sanitizeId(nextBanner.id || 'hero-main');
      const normalized = { ...nextBanner, id };
      setBanner(normalized);
      writeLocalJson(LOCAL_BANNER_KEY, normalized);
      try {
        const writeClient = getSupabaseWriteClient();
        const { error } = await writeClient.from('banners').upsert(
          {
            id,
            title: normalized.title,
            subtitle: normalized.subtitle,
            cta_text: normalized.ctaText,
            image: normalized.image,
            flash_sale_end_at: normalized.flashSaleEndAt || '',
            is_active: normalized.isActive,
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'id' }
        );
        if (error && !isTableMissingError(error)) {
          showToast(error.message || 'Could not save hero banner.', 'error');
          return;
        }
        showToast('Hero banner updated', 'success');
      } catch {
        showToast('Hero banner updated', 'success');
      }
    },
    [isAdmin, showToast]
  );

  const savePromo = useCallback(
    async (nextPromo: PromoBanner): Promise<boolean> => {
      if (!isAdmin) {
        showToast('Only the store admin can edit promo banners.', 'error');
        return false;
      }
      const id = sanitizeId(nextPromo.id || `promo_${Date.now()}`);
      const nowIso = new Date().toISOString();
      const basePayload = {
        id,
        title: nextPromo.title.trim().slice(0, 140),
        subtitle: nextPromo.subtitle.trim().slice(0, 300),
        button_text: nextPromo.buttonText.trim().slice(0, 40) || 'Shop Now',
        button_link: nextPromo.buttonLink.trim().slice(0, 300) || 'All',
        image_url: nextPromo.imageUrl.trim(),
        is_active: Boolean(nextPromo.isActive),
        created_at: nextPromo.createdAt || nowIso,
      };
      const extendedPayload = {
        ...basePayload,
        starts_at: nextPromo.startsAt?.trim() ? nextPromo.startsAt.trim() : null,
        ends_at: nextPromo.endsAt?.trim() ? nextPromo.endsAt.trim() : null,
      };

      try {
        const writeClient = getSupabaseWriteClient();
        let { error } = await writeClient
          .from('promos')
          .upsert(extendedPayload, { onConflict: 'id' });

        if (error && String((error as { code?: string }).code || '') === '42703') {
          const fallbackRes = await writeClient
            .from('promos')
            .upsert(basePayload, { onConflict: 'id' });
          error = fallbackRes.error;
        }

        if (error) {
          if (isTableMissingError(error)) {
            setPromosTableMissing(true);
            showToast('Promo is loading...', 'info');
            return false;
          }
          showToast(error.message || 'Could not save promo banner.', 'error');
          return false;
        }

        setPromosTableMissing(false);
        const saved: PromoBanner = {
          ...nextPromo,
          id,
          title: basePayload.title,
          subtitle: basePayload.subtitle,
          buttonText: basePayload.button_text,
          buttonLink: basePayload.button_link,
          imageUrl: basePayload.image_url || DEFAULT_PROMO_IMAGE,
          isActive: basePayload.is_active,
          createdAt: basePayload.created_at,
        };
        setPromos((prev) => {
          const exists = prev.some((p) => p.id === id);
          return exists ? prev.map((p) => (p.id === id ? saved : p)) : [saved, ...prev];
        });
        showToast('Promo banner saved!', 'success');
        return true;
      } catch (err) {
        showToast(
          err instanceof Error ? err.message : 'Could not save promo banner.',
          'error'
        );
        return false;
      }
    },
    [isAdmin, showToast]
  );

  const savePromosBulk = useCallback(
    async (items: PromoBanner[]): Promise<number> => {
      if (!isAdmin) {
        showToast('Only the store admin can add promo banners.', 'error');
        return 0;
      }
      const validItems = items.filter((p) => p.title.trim().length > 0);
      if (validItems.length === 0) return 0;

      const baseTs = Date.now();
      const basePayloads = validItems.map((p, idx) => ({
        id: sanitizeId(p.id || `promo_${baseTs}_${idx}`),
        title: p.title.trim().slice(0, 140),
        subtitle: (p.subtitle || '').trim().slice(0, 300),
        button_text: (p.buttonText || '').trim().slice(0, 40) || 'Shop Now',
        button_link: (p.buttonLink || '').trim().slice(0, 300) || 'All',
        image_url: (p.imageUrl || '').trim() || DEFAULT_PROMO_IMAGE,
        is_active: p.isActive !== false,
        created_at: p.createdAt || new Date(baseTs + idx).toISOString(),
      }));
      const extendedPayloads = basePayloads.map((bp, idx) => ({
        ...bp,
        starts_at: validItems[idx].startsAt?.trim() ? validItems[idx].startsAt?.trim() : null,
        ends_at: validItems[idx].endsAt?.trim() ? validItems[idx].endsAt?.trim() : null,
      }));

      try {
        const writeClient = getSupabaseWriteClient();
        let { error } = await writeClient
          .from('promos')
          .upsert(extendedPayloads, { onConflict: 'id' });

        if (error && String((error as { code?: string }).code || '') === '42703') {
          const fallbackRes = await writeClient
            .from('promos')
            .upsert(basePayloads, { onConflict: 'id' });
          error = fallbackRes.error;
        }

        if (error) {
          if (isTableMissingError(error)) {
            setPromosTableMissing(true);
            showToast('Promo is loading...', 'info');
            return 0;
          }
          showToast(error.message || 'Could not save promo banners.', 'error');
          return 0;
        }

        setPromosTableMissing(false);
        const savedPromos: PromoBanner[] = basePayloads.map((bp, idx) => ({
          ...validItems[idx],
          id: bp.id,
          title: bp.title,
          subtitle: bp.subtitle,
          buttonText: bp.button_text,
          buttonLink: bp.button_link,
          imageUrl: bp.image_url,
          isActive: bp.is_active,
          createdAt: bp.created_at,
        }));

        setPromos((prev) => {
          const map = new Map(prev.map((item) => [item.id, item]));
          savedPromos.forEach((sp) => map.set(sp.id, sp));
          return [
            ...savedPromos.filter((sp) => !prev.some((o) => o.id === sp.id)),
            ...prev.map((o) => map.get(o.id) || o),
          ];
        });
        showToast(`${savedPromos.length} promo banner${savedPromos.length === 1 ? '' : 's'} saved!`, 'success');
        return savedPromos.length;
      } catch (err) {
        showToast(
          err instanceof Error ? err.message : 'Could not save promo banners.',
          'error'
        );
        return 0;
      }
    },
    [isAdmin, showToast]
  );

  const togglePromoActive = useCallback(
    async (promo: PromoBanner) => {
      if (!isAdmin) {
        showToast('Only the store admin can update promo banners.', 'error');
        return;
      }
      const nextActive = !promo.isActive;
      try {
        const writeClient = getSupabaseWriteClient();
        const { error } = await writeClient
          .from('promos')
          .update({ is_active: nextActive })
          .eq('id', promo.id);

        if (error) {
          if (isTableMissingError(error)) {
            setPromosTableMissing(true);
            showToast('Promo is loading...', 'info');
            return;
          }
          showToast(error.message || 'Could not toggle promo status.', 'error');
          return;
        }
        setPromos((prev) =>
          prev.map((p) => (p.id === promo.id ? { ...p, isActive: nextActive } : p))
        );
        showToast(nextActive ? 'Promo activated' : 'Promo turned off', 'info');
      } catch (err) {
        showToast(
          err instanceof Error ? err.message : 'Could not update promo status.',
          'error'
        );
      }
    },
    [isAdmin, showToast]
  );

  const deletePromo = useCallback(
    async (promoId: string) => {
      if (!isAdmin) {
        showToast('Only the store admin can delete promo banners.', 'error');
        return;
      }
      try {
        const writeClient = getSupabaseWriteClient();
        const { error } = await writeClient.from('promos').delete().eq('id', promoId);
        if (error) {
          if (isTableMissingError(error)) {
            setPromosTableMissing(true);
            showToast('Promo is loading...', 'info');
            return;
          }
          showToast(error.message || 'Could not delete promo banner.', 'error');
          return;
        }
        setPromos((prev) => prev.filter((p) => p.id !== promoId));
        showToast('Promo banner deleted', 'info');
      } catch (err) {
        showToast(
          err instanceof Error ? err.message : 'Could not delete promo banner.',
          'error'
        );
      }
    },
    [isAdmin, showToast]
  );

  const markNotificationRead = useCallback(
    async (notificationId: string) => {
      if (!isAdmin || !notificationId) return;
      setAdminNotifications((prev) =>
        prev.map((n) => (n.id === notificationId ? { ...n, isRead: true } : n))
      );
      try {
        const client = getSupabaseWriteClient();
        await client.from('notifications').update({ is_read: true }).eq('id', notificationId);
      } catch {
        // Keep optimistic state
      }
    },
    [isAdmin]
  );

  const markAllNotificationsRead = useCallback(async () => {
    if (!isAdmin) return;
    const unreadIds = adminNotifications.filter((n) => !n.isRead).map((n) => n.id);
    if (unreadIds.length === 0) return;
    setAdminNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
    try {
      const client = getSupabaseWriteClient();
      await client.from('notifications').update({ is_read: true }).in('id', unreadIds);
    } catch {
      // Keep optimistic state
    }
  }, [isAdmin, adminNotifications]);

  const unreadNotificationCount = useMemo(
    () => adminNotifications.filter((n) => !n.isRead).length,
    [adminNotifications]
  );

  const saveSettings = useCallback(
    async (nextSettings: StoreSettings) => {
      if (!isAdmin) return;
      const sanitized: StoreSettings = {
        storeName: nextSettings.storeName.trim().slice(0, 80) || 'House of Omotuns',
        slogan: (nextSettings.slogan || DEFAULT_SETTINGS.slogan).trim().slice(0, 120),
        contactEmail: nextSettings.contactEmail.trim().slice(0, 120),
        adminEmail: (nextSettings.adminEmail || ADMIN_EMAIL).trim().slice(0, 120) || ADMIN_EMAIL,
        whatsappNumber: nextSettings.whatsappNumber.trim().slice(0, 30),
        instagramHandle: (nextSettings.instagramHandle || DEFAULT_SETTINGS.instagramHandle).trim().slice(0, 60),
        tiktokHandle: (nextSettings.tiktokHandle || DEFAULT_SETTINGS.tiktokHandle).trim().slice(0, 60),
        freeDeliveryThreshold: Math.max(0, Number(nextSettings.freeDeliveryThreshold) || 0),
        lagosDeliveryFee: Math.max(0, Number(nextSettings.lagosDeliveryFee) || 0),
        interstateDeliveryFee: Math.max(0, Number(nextSettings.interstateDeliveryFee) || 0),
        pickupAddress: normalizeStorePickupAddress(nextSettings.pickupAddress).slice(0, 240),
        bankName: nextSettings.bankName.trim().slice(0, 80),
        bankAccountName: nextSettings.bankAccountName.trim().slice(0, 100),
        bankAccountNumber: nextSettings.bankAccountNumber.trim().slice(0, 30),
      };

      setSettings(sanitized);
      writeLocalJson(LOCAL_SETTINGS_KEY, sanitized);

      try {
        const writeClient = getSupabaseWriteClient();
        const { error } = await writeClient.from('settings').upsert(
          {
            id: 'storeConfig',
            store_name: sanitized.storeName,
            slogan: sanitized.slogan,
            contact_email: sanitized.contactEmail,
            admin_email: sanitized.adminEmail,
            whatsapp_number: sanitized.whatsappNumber,
            instagram_handle: sanitized.instagramHandle,
            tiktok_handle: sanitized.tiktokHandle,
            free_delivery_threshold: sanitized.freeDeliveryThreshold,
            lagos_delivery_fee: sanitized.lagosDeliveryFee,
            interstate_delivery_fee: sanitized.interstateDeliveryFee,
            pickup_address: sanitized.pickupAddress,
            bank_name: sanitized.bankName,
            bank_account_name: sanitized.bankAccountName,
            bank_account_number: sanitized.bankAccountNumber,
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'id' }
        );
        if (error && !isTableMissingError(error)) {
          showToast(error.message || 'Could not sync settings to Supabase.', 'error');
          return;
        }
        showToast('Store settings saved', 'success');
      } catch {
        showToast('Store settings saved', 'success');
      }
    },
    [isAdmin, showToast]
  );

  const persistSupabaseOrderStatusUpdate = useCallback(
    async (
      orderId: string,
      status: OrderStatus,
      paymentStatus: PaymentStatus,
      stockState: 'deducted' | 'restored',
      paidAt: string | undefined,
      rejectionReason: string | undefined,
      nowIso: string
    ) => {
      try {
        const writeClient = getSupabaseWriteClient();
        const extendedUpdate = {
          status,
          payment_status: paymentStatus,
          stock_state: stockState,
          ...(paidAt ? { paid_at: paidAt } : {}),
          ...(rejectionReason !== undefined
            ? { payment_rejection_reason: rejectionReason }
            : {}),
          updated_at: nowIso,
        };
        let { error } = await writeClient.from('orders').update(extendedUpdate).eq('id', orderId);
        if (error && isColumnMissingError(error)) {
          const retryRes = await writeClient.from('orders').update({ status }).eq('id', orderId);
          error = retryRes.error;
        }
        if (error) {
          console.warn('Supabase order status update warning:', error.message);
        }
      } catch {
        // Local state already updated
      }
    },
    []
  );

  const updateOrderStatus = useCallback(
    async (
      orderId: string,
      status: OrderStatus,
      paymentStatus?: PaymentStatus,
      rejectionReason?: string
    ) => {
      if (!isAdmin) return;
      const normalizedNextStatus = normalizeOrderStatus(status);
      const target = orders.find((o) => o.id === orderId);
      const rawPaymentStatus = paymentStatus ?? target?.paymentStatus ?? 'Awaiting Verification';
      const targetIsPaystack = isPaystackOrder(target) || rawPaymentStatus === 'Paid - Paystack';
      const statusImpliesPaid =
        normalizedNextStatus === 'Paid' ||
        normalizedNextStatus === 'Processing' ||
        normalizedNextStatus === 'Shipped' ||
        normalizedNextStatus === 'Ready for Pickup' ||
        normalizedNextStatus === 'Delivered';

      const nextPaymentStatus: PaymentStatus =
        rawPaymentStatus === 'Payment Rejected'
          ? 'Payment Rejected'
          : targetIsPaystack || statusImpliesPaid
          ? 'Paid'
          : rawPaymentStatus;

      const isCancellingOrRejecting =
        normalizedNextStatus === 'Cancelled' || nextPaymentStatus === 'Payment Rejected';
      const isVerifiedPaid =
        nextPaymentStatus === 'Paid - Bank Transfer' ||
        nextPaymentStatus === 'Paid' ||
        targetIsPaystack ||
        statusImpliesPaid;
      const prevStockState = target?.stockState ?? 'deducted';
      let nextStockState: 'deducted' | 'restored' = prevStockState;

      if (isCancellingOrRejecting && target && prevStockState !== 'restored') {
        await applyOrderStockChange(target.items, 'restore');
        nextStockState = 'restored';
      } else if (!isCancellingOrRejecting && isVerifiedPaid && target && prevStockState === 'restored') {
        await applyOrderStockChange(target.items, 'deduct');
        nextStockState = 'deducted';
      }

      const nowIso = new Date().toISOString();
      const paidAt = isVerifiedPaid ? target?.paidAt || nowIso : target?.paidAt;
      const nextRejectionReason =
        rejectionReason !== undefined
          ? rejectionReason.trim().slice(0, 300)
          : nextPaymentStatus === 'Paid - Bank Transfer' || nextPaymentStatus === 'Paid'
          ? ''
          : target?.paymentRejectionReason;

      const updatedOrder: Order | null = target
        ? {
            ...target,
            status: normalizedNextStatus,
            paymentStatus: nextPaymentStatus,
            stockState: nextStockState,
            ...(paidAt ? { paidAt } : {}),
            ...(nextRejectionReason !== undefined
              ? { paymentRejectionReason: nextRejectionReason }
              : {}),
            updatedAt: nowIso,
          }
        : null;

      if (updatedOrder) {
        setSupabaseOrders((prev) =>
          prev.some((o) => o.id === orderId)
            ? prev.map((o) => (o.id === orderId ? updatedOrder : o))
            : prev
        );
        setLastOrder((prev) => (prev && prev.id === orderId ? updatedOrder : prev));
        persistLocalOrderBackup(updatedOrder);
      }

      const displayNumber = target?.orderNumber || orderId;
      showToast(`Order ${displayNumber} updated to ${normalizedNextStatus}`, 'success');

      await persistSupabaseOrderStatusUpdate(
        orderId,
        normalizedNextStatus,
        nextPaymentStatus,
        nextStockState,
        paidAt,
        nextRejectionReason,
        nowIso
      );

      if (!target || normalizeOrderStatus(target.status) !== normalizedNextStatus) {
        void sendOrderStatusEmail(orderId, normalizedNextStatus);
      }
    },
    [
      isAdmin,
      orders,
      applyOrderStockChange,
      persistLocalOrderBackup,
      persistSupabaseOrderStatusUpdate,
      showToast,
    ]
  );

  // Automatic 2-step Confirm Payment: Paid -> immediately Processing in same click, calling send-order-status-email for both
  const confirmOrderPayment = useCallback(
    async (order: Order) => {
      if (!isAdmin) return;
      const nowIso = new Date().toISOString();
      const paidAt = order.paidAt || nowIso;
      const prevStockState = order.stockState ?? 'deducted';
      let nextStockState: 'deducted' | 'restored' = prevStockState;

      if (prevStockState === 'restored') {
        await applyOrderStockChange(order.items, 'deduct');
        nextStockState = 'deducted';
      }

      // Step 1: Update Supabase orders.status -> 'Paid' & send 'Paid' status email
      await persistSupabaseOrderStatusUpdate(
        order.id,
        'Paid',
        'Paid',
        nextStockState,
        paidAt,
        '',
        nowIso
      );
      void sendOrderStatusEmail(order.id, 'Paid');

      // Step 2: Immediately update Supabase orders.status -> 'Processing' & send 'Processing' status email
      const processingIso = new Date().toISOString();
      const updatedOrder: Order = {
        ...order,
        status: 'Processing',
        paymentStatus: 'Paid',
        stockState: nextStockState,
        paidAt,
        paymentRejectionReason: '',
        updatedAt: processingIso,
      };

      setSupabaseOrders((prev) =>
        prev.some((o) => o.id === order.id)
          ? prev.map((o) => (o.id === order.id ? updatedOrder : o))
          : prev
      );
      setLastOrder((prev) => (prev && prev.id === order.id ? updatedOrder : prev));
      persistLocalOrderBackup(updatedOrder);

      showToast(`Payment confirmed — Order ${order.orderNumber} is now Processing`, 'success');

      await persistSupabaseOrderStatusUpdate(
        order.id,
        'Processing',
        'Paid',
        nextStockState,
        paidAt,
        '',
        processingIso
      );
      void sendOrderStatusEmail(order.id, 'Processing');
    },
    [isAdmin, applyOrderStockChange, persistLocalOrderBackup, persistSupabaseOrderStatusUpdate, showToast]
  );

  const verifyBankTransferOrder = useCallback(
    async (order: Order) => {
      await confirmOrderPayment(order);
    },
    [confirmOrderPayment]
  );

  const verifyAndConfirmOrder = useCallback(
    async (order: Order) => {
      await confirmOrderPayment(order);
    },
    [confirmOrderPayment]
  );

  const rejectBankTransferReceipt = useCallback(
    async (order: Order, reason: string) => {
      if (!isAdmin) return;
      await updateOrderStatus(
        order.id,
        order.status,
        'Payment Rejected',
        reason.trim() || 'Payment could not be verified. Please contact us on WhatsApp.'
      );
    },
    [isAdmin, updateOrderStatus]
  );

  const fetchAllCustomers = useCallback(async () => {
    if (!isAdmin) return;
    try {
      if (!userProfilesMissingRef.current) {
        const { data, error } = await supabase.from('user_profiles').select('*');
        if (!error && Array.isArray(data) && data.length > 0) {
          setAllCustomers(
            data.map((row: Record<string, unknown>) => ({
              uid: String(row.uid || ''),
              email: String(row.email || ''),
              displayName: String(row.display_name || 'Customer'),
              phone: String(row.phone || ''),
              defaultAddress: String(row.default_address || ''),
              defaultCity: String(row.default_city || ''),
              defaultState: String(row.default_state || 'Lagos'),
              role: row.role === 'admin' ? 'admin' : 'customer',
            }))
          );
          return;
        }
        if (error && isTableMissingError(error)) {
          userProfilesMissingRef.current = true;
        }
      }

      // Derive customer directory from Supabase orders if user_profiles isn't populated yet
      const byEmail = new Map<string, UserProfile>();
      orders.forEach((o) => {
        const email = (o.customerEmail || '').trim().toLowerCase();
        const key = email || o.userId || o.customerName;
        if (!key || byEmail.has(key)) return;
        byEmail.set(key, {
          uid: o.userId || o.id,
          email: o.customerEmail || '',
          displayName: o.customerName || 'Customer',
          phone: o.customerPhone || '',
          defaultAddress: o.address || '',
          defaultCity: o.city || '',
          defaultState: o.state || 'Lagos',
          role: email === ADMIN_EMAIL ? 'admin' : 'customer',
        });
      });
      setAllCustomers(Array.from(byEmail.values()));
    } catch {
      // Non-fatal
    }
  }, [isAdmin, orders]);

  const value: StoreContextValue = {
    route,
    selectedProductId,
    selectedBlogSlug,
    selectedCategory,
    searchQuery,
    navigate,
    setSelectedCategory,
    setSearchQuery,
    products,
    categories,
    banner,
    promos,
    activePromo,
    activePromos,
    promosTableMissing,
    settings,
    reviews,
    orders,
    adminNotifications,
    unreadNotificationCount,
    allCustomers,
    loadingCatalog: !hasLoadedProducts,
    user,
    userProfile,
    isAdmin,
    authLoading,
    showWelcomeModal,
    dismissWelcomeModal,
    signInWithGoogle,
    signInWithEmail,
    signUpWithEmail,
    resendVerificationEmail,
    logout,
    saveUserProfile,
    cart,
    wishlistIds,
    cartCount,
    cartSubtotal,
    addToCart,
    updateCartQuantity,
    removeFromCart,
    clearCart,
    toggleWishlist,
    calculateDeliveryFee,
    calculateWaybillFee,
    lastOrder,
    initialTrackingQuery,
    initialTrackingEmail,
    placeBankTransferOrder,
    confirmOrderPayment,
    verifyBankTransferOrder,
    verifyAndConfirmOrder,
    rejectBankTransferReceipt,
    sendOrderConfirmationEmail,
    lookupOrderForTracking,
    submitReview,
    moderateReview,
    deleteReview,
    fetchAllReviews,
    saveProduct,
    saveProductsBulk,
    quickUpdateProductStock,
    deleteProduct,
    toggleProductVisibility,
    saveCategory,
    saveBanner,
    refreshPromos: fetchPromosFromSupabase,
    savePromo,
    savePromosBulk,
    togglePromoActive,
    deletePromo,
    saveSettings,
    markNotificationRead,
    markAllNotificationsRead,
    updateOrderStatus,
    fetchAllCustomers,
    toasts,
    showToast,
  };

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
};

export function useStore() {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useStore must be used inside StoreProvider');
  return ctx;
}
