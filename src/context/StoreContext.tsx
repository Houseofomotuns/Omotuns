import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  User,
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendEmailVerification,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile as updateAuthProfile,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getDocsFromServer,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  isFirestoreQuotaError,
  isFirestoreTransientOrQuotaError,
  OperationType,
} from '../lib/firebase';
import {
  SupabaseProductRow,
  SupabasePromoRow,
  getSupabaseWriteClient,
  mapSupabaseRowToProduct,
  mapSupabaseRowToPromo,
  supabase,
} from '../lib/supabase';
import {
  ADMIN_EMAIL,
  AppRoute,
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
  normalizeCategoryName,
} from '../types';
import {
  DEFAULT_BANNER,
  DEFAULT_CATEGORIES,
  DEFAULT_SETTINGS,
  DELETED_STUCK_ORDER_IDS,
  DELETED_STUCK_TRACKING_KEYS,
  DEMO_PRODUCT_IDS,
  STORE_ADDRESS,
  isDeletedStuckOrder,
  isLegacyStoreAddress,
  makeTrackingLookupKey,
  matchesOrderReferenceOrId,
  normalizeStorePickupAddress,
} from '../data/seedData';
import { dispatchOrderConfirmationEmail } from '../utils/orderEmail';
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

interface ToastMessage {
  id: number;
  text: string;
  tone: 'success' | 'error' | 'info';
}

export interface MigrationResult {
  migratedProducts: number;
  skippedProducts: number;
  migratedOrders: number;
  skippedOrders: number;
  migratedReviews: number;
  skippedReviews: number;
  migratedSettings: boolean;
  skippedSettings: boolean;
  foundAnyLocalData: boolean;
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
  allCustomers: UserProfile[];
  loadingCatalog: boolean;

  // Auth
  user: User | null;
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
  updateOrderStatus: (
    orderId: string,
    status: OrderStatus,
    paymentStatus?: PaymentStatus,
    rejectionReason?: string
  ) => Promise<void>;
  fetchAllCustomers: () => Promise<void>;
  seedDatabaseDefaults: () => Promise<void>;
  syncFromFirestore: (options?: { silentToast?: boolean }) => Promise<void>;
  syncingFromCloud: boolean;
  migrateLocalDataToFirestore: () => Promise<MigrationResult | null>;
  migratingToCloud: boolean;

  // Toast
  toasts: ToastMessage[];
  showToast: (text: string, tone?: 'success' | 'error' | 'info') => void;
}

const StoreContext = createContext<StoreContextValue | null>(null);

const LOCAL_CART_KEY = 'hoo_cart_v1';
const LOCAL_WISHLIST_KEY = 'hoo_wishlist_v1';
const LEGACY_PRODUCTS_KEY = 'hoo_cached_products_v1';
const LEGACY_ORDERS_KEY = 'hoo_local_orders_v1';
const LEGACY_LAST_ORDER_KEY = 'hoo_last_order_v1';
const LEGACY_REVIEWS_KEY = 'hoo_cached_reviews_v1';
const LEGACY_SETTINGS_KEY = 'hoo_cached_settings_v1';
const LEGACY_CATEGORIES_KEY = 'hoo_cached_categories_v1';
const LEGACY_BANNER_KEY = 'hoo_cached_banner_v1';

function readLocalBackupJson<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch {
    return null;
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

  if (isPaystackOrder(order) && order.paymentStatus !== 'Payment Rejected') {
    const fallbackPaidAt =
      order.paidAt ||
      (typeof order.createdAt === 'string' ? order.createdAt : undefined);
    return {
      ...order,
      address: normalizedAddress,
      city: normalizedCity,
      state: normalizedState,
      paymentStatus: 'Paid',
      ...(fallbackPaidAt ? { paidAt: fallbackPaidAt } : {}),
    };
  }

  if (
    normalizedAddress !== order.address ||
    normalizedCity !== order.city ||
    normalizedState !== order.state
  ) {
    return {
      ...order,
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
  if (trackCode) {
    return { route: 'tracking', trackCode, trackEmail };
  }

  const productParam = (params.get('product') || '').trim();
  if (productParam) {
    return { route: 'product', productId: productParam, trackCode, trackEmail };
  }

  const cleanPath = pathname.replace(/\/+$/, '') || '/';
  const lower = cleanPath.toLowerCase();

  if (lower === '/shop') return { route: 'shop', trackCode, trackEmail };
  if (lower === '/cart') return { route: 'cart', trackCode, trackEmail };
  if (lower === '/checkout') return { route: 'checkout', trackCode, trackEmail };
  if (lower === '/order-success') return { route: 'order-success', trackCode, trackEmail };
  if (lower === '/account') return { route: 'account', trackCode, trackEmail };
  if (lower === '/tracking' || lower === '/track-order') {
    return { route: 'tracking', trackCode, trackEmail };
  }
  if (lower === '/wishlist') return { route: 'wishlist', trackCode, trackEmail };
  if (lower === '/admin') return { route: 'admin', trackCode, trackEmail };
  if (lower === '/admin/migrate') return { route: 'home', trackCode, trackEmail };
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
    case 'wishlist':
      return '/wishlist';
    case 'admin':
      return '/admin';
    case 'admin-migrate':
      return '/admin/migrate';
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
  wishlist: {
    title: 'Saved Wishlist | House of Omotuns',
    description: 'View your saved favorite items from House of Omotuns.',
  },
  admin: {
    title: 'Store Admin Dashboard | House of Omotuns',
    description: 'Manage products, orders, customer reviews, and store settings.',
  },
  'admin-migrate': {
    title: 'Product Migration | House of Omotuns',
    description: 'Admin-only tool to migrate products from Firestore to Supabase.',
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
  const [categories, setCategories] = useState<Category[]>(DEFAULT_CATEGORIES);
  const [banner, setBanner] = useState<Banner>(DEFAULT_BANNER);
  const [promos, setPromos] = useState<PromoBanner[]>([]);
  const [promosTableMissing, setPromosTableMissing] = useState(false);
  const [settings, setSettings] = useState<StoreSettings>(DEFAULT_SETTINGS);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [firestoreOrders, setFirestoreOrders] = useState<Order[]>([]);
  const [allCustomers, setAllCustomers] = useState<UserProfile[]>([]);
  const [lastOrder, setLastOrder] = useState<Order | null>(null);
  const [syncingFromCloud, setSyncingFromCloud] = useState(false);
  const [migratingToCloud, setMigratingToCloud] = useState(false);

  const [user, setUser] = useState<User | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [authLoading, setAuthLoading] = useState(true);

  const [rawCart, setRawCart] = useState<CartItem[]>(() => {
    try {
      const raw = localStorage.getItem(LOCAL_CART_KEY);
      return raw ? (JSON.parse(raw) as CartItem[]) : [];
    } catch {
      return [];
    }
  });
  const [wishlistIds, setWishlistIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(LOCAL_WISHLIST_KEY);
      return raw ? (JSON.parse(raw) as string[]) : [];
    } catch {
      return [];
    }
  });

  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [showWelcomeModal, setShowWelcomeModal] = useState(false);
  const purgedStuckOrdersRef = useRef(false);
  const syncedPaystackOrdersRef = useRef<Set<string>>(new Set());
  const quotaHitRef = useRef(false);
  const productsFetchGenRef = useRef(0);
  const productsCategoriesColRef = useRef<boolean | null>(null);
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

  const handleTransientOrQuotaListenerError = useCallback(
    (error: unknown, operationType: OperationType, path: string): boolean => {
      if (isFirestoreTransientOrQuotaError(error)) {
        if (isFirestoreQuotaError(error) && !quotaHitRef.current) {
          quotaHitRef.current = true;
          setHasLoadedProducts(true);
          console.warn(`Firestore daily read quota reached (${path}).`);
          showToast('Database daily read quota reached — please try again shortly.', 'info');
        }
        return true;
      }
      handleFirestoreError(error, operationType, path);
    },
    [showToast]
  );

  const isAdmin = Boolean(user && user.email?.toLowerCase() === ADMIN_EMAIL && user.emailVerified);

  // Storefront products come exclusively from Supabase `products` table
  const products = supabaseProducts;

  // Live-synced cart: always resolves price, name, and color-specific image from live products catalog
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

  // Note: Legacy localStorage keys are intentionally preserved intact as a local backup.

  // Persist guest cart & wishlist locally (signed-in users also sync directly to Firestore subcollections)
  useEffect(() => {
    try {
      localStorage.setItem(LOCAL_CART_KEY, JSON.stringify(rawCart));
    } catch {
      // ignore storage quota errors
    }
  }, [rawCart]);

  useEffect(() => {
    try {
      localStorage.setItem(LOCAL_WISHLIST_KEY, JSON.stringify(wishlistIds));
    } catch {
      // ignore
    }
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

  // Sync browser Back/Forward navigation with app route state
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

  // Update <title> and OG/Twitter meta tags dynamically for every route & shared product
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

  // Auth listener & user profile sync
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser);
      if (!firebaseUser) {
        setUserProfile(null);
        setFirestoreOrders([]);
        setAllCustomers([]);
        setAuthLoading(false);
        return;
      }

      if (firebaseUser.emailVerified) {
        const isStoreAdmin = firebaseUser.email?.toLowerCase() === ADMIN_EMAIL;
        const fallbackProfile: UserProfile = {
          uid: firebaseUser.uid,
          email: firebaseUser.email || '',
          displayName: firebaseUser.displayName || firebaseUser.email?.split('@')[0] || 'Customer',
          phone: '',
          defaultAddress: '',
          defaultCity: '',
          defaultState: 'Lagos',
          role: isStoreAdmin ? 'admin' : 'customer',
        };
        try {
          const userRef = doc(db, 'users', firebaseUser.uid);
          const snap = await getDoc(userRef);
          if (!snap.exists()) {
            await setDoc(userRef, {
              ...fallbackProfile,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
            setUserProfile(fallbackProfile);
          } else {
            setUserProfile(snap.data() as UserProfile);
          }
        } catch (err) {
          if (isFirestoreTransientOrQuotaError(err)) {
            setUserProfile(fallbackProfile);
          } else {
            console.error('Profile sync error:', err);
          }
        }
      }
      setAuthLoading(false);
    });
    return () => unsub();
  }, []);

  // Sync categories, banner, and store settings (never seeds demo/sample products)
  const seedDatabaseDefaults = useCallback(async () => {
    if (!isAdmin) return;
    try {
      const batch = writeBatch(db);
      // Remove any legacy category documents so only the 7 unified categories exist
      ['cat_clothes', 'cat_eye_glasses', 'cat_bags', 'cat_caps', 'cat_shoes', 'cat_watches', 'cat_kiddies'].forEach(
        (legacyId) => {
          batch.delete(doc(db, 'categories', legacyId));
        }
      );
      // Remove any legacy demo/sample products from Firestore
      DEMO_PRODUCT_IDS.forEach((demoId) => {
        batch.delete(doc(db, 'products', demoId));
      });
      DEFAULT_CATEGORIES.forEach((cat) => {
        batch.set(doc(db, 'categories', cat.id), {
          name: cat.name,
          slug: cat.slug,
          image: cat.image,
          description: cat.description,
          sortOrder: cat.sortOrder,
          isVisible: cat.isVisible,
          updatedAt: serverTimestamp(),
        });
      });
      batch.set(doc(db, 'banners', DEFAULT_BANNER.id), {
        title: DEFAULT_BANNER.title,
        subtitle: DEFAULT_BANNER.subtitle,
        ctaText: DEFAULT_BANNER.ctaText,
        image: DEFAULT_BANNER.image,
        flashSaleEndAt: DEFAULT_BANNER.flashSaleEndAt || '',
        isActive: DEFAULT_BANNER.isActive,
        updatedAt: serverTimestamp(),
      });
      batch.set(doc(db, 'settings', 'storeConfig'), {
        ...DEFAULT_SETTINGS,
        updatedAt: serverTimestamp(),
      });

      await batch.commit();
      showToast('Store settings & categories synced (demo products removed)', 'success');
    } catch (error) {
      if (isFirestoreTransientOrQuotaError(error)) {
        showToast(
          isFirestoreQuotaError(error)
            ? 'Database quota reached for today — try syncing later.'
            : 'Database is currently offline — will sync once connected.',
          'info'
        );
        return;
      }
      handleFirestoreError(error, OperationType.WRITE, 'settings/storeConfig');
    }
  }, [isAdmin, showToast]);

  // Live Products Loader & Realtime Subscription from Supabase `products` table
  const fetchProductsFromSupabase = useCallback(async () => {
    const gen = ++productsFetchGenRef.current;
    const client = isAdmin ? getSupabaseWriteClient() : supabase;

    try {
      // Fetch lightweight ordered catalog metadata first (~19 KB) so Postgres never hits 57014
      // statement timeout sorting/serializing ~14 MB of base64 images in a single unpaginated query.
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
        return;
      }

      const lightRows = (
        Array.isArray(metaData) ? (metaData as unknown as SupabaseProductRow[]) : []
      ).filter((row) => Boolean(row?.id) && !DEMO_PRODUCT_IDS.has(String(row.id)));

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
        const { data, error } = await client
          .from('products')
          .select(chunkCols)
          .in('id', ids);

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
      // Realtime optional; direct fetches still run on load and every mutation
    }

    return () => {
      if (realtimeTimer) clearTimeout(realtimeTimer);
      if (channel) {
        void supabase.removeChannel(channel);
      }
    };
  }, [fetchProductsFromSupabase]);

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
        const errCode = String((error as { code?: string }).code || '');
        const errMsg = String(error.message || '').toLowerCase();
        if (
          errCode === 'PGRST205' ||
          errCode === '42P01' ||
          errMsg.includes('does not exist') ||
          errMsg.includes('schema cache')
        ) {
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

  // Live Settings, Categories, Banners, and Reviews Subscriptions from Firestore (cloud-synced across all devices)
  useEffect(() => {
    const reviewsQuery = isAdmin
      ? collection(db, 'reviews')
      : query(collection(db, 'reviews'), where('status', '==', 'published'));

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

    const unsubSettings = onSnapshot(
      doc(db, 'settings', 'storeConfig'),
      (snap) => {
        if (snap.exists()) {
          const loaded = snap.data() as Partial<StoreSettings>;
          const normalizedPickupAddress = normalizeStorePickupAddress(loaded.pickupAddress);
          const nextSettings: StoreSettings = {
            ...DEFAULT_SETTINGS,
            ...loaded,
            pickupAddress: normalizedPickupAddress,
          };
          setSettings(nextSettings);
          if (isAdmin && isLegacyStoreAddress(loaded.pickupAddress) && !quotaHitRef.current) {
            void updateDoc(doc(db, 'settings', 'storeConfig'), {
              pickupAddress: STORE_ADDRESS,
              updatedAt: serverTimestamp(),
            }).catch(() => {});
          }
        }
      },
      (error) => {
        handleTransientOrQuotaListenerError(error, OperationType.GET, 'settings/storeConfig');
      }
    );

    const unsubCategories = onSnapshot(
      collection(db, 'categories'),
      (snap) => {
        if (!snap.empty) {
          const allowed = new Set<string>(CATEGORIES);
          const list = snap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<Category, 'id'>) }))
            .filter((c) => allowed.has(c.name))
            .sort((a, b) => a.sortOrder - b.sortOrder);
          if (list.length === CATEGORIES.length) {
            setCategories(list);
          }
        }
      },
      (error) => {
        handleTransientOrQuotaListenerError(error, OperationType.LIST, 'categories');
      }
    );

    const unsubBanners = onSnapshot(
      collection(db, 'banners'),
      (snap) => {
        if (!snap.empty) {
          const docSnap = snap.docs[0];
          setBanner({ id: docSnap.id, ...(docSnap.data() as Omit<Banner, 'id'>) });
        }
      },
      (error) => {
        handleTransientOrQuotaListenerError(error, OperationType.LIST, 'banners');
      }
    );

    const unsubReviews = onSnapshot(
      reviewsQuery,
      (snap) => {
        const revList = snap.docs
          .map((d) => ({
            status: 'published' as ReviewStatus,
            ...(d.data() as Omit<Review, 'id'>),
            id: d.id,
          }))
          .sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt));
        setReviews(revList);
      },
      (error) => {
        handleTransientOrQuotaListenerError(error, OperationType.LIST, 'reviews');
      }
    );

    return () => {
      unsubSettings();
      unsubCategories();
      unsubBanners();
      unsubReviews();
    };
  }, [isAdmin, handleTransientOrQuotaListenerError]);

  const syncFromFirestore = useCallback(async (options?: { silentToast?: boolean }) => {
    setSyncingFromCloud(true);
    try {
      const reviewsQuery = isAdmin
        ? collection(db, 'reviews')
        : query(collection(db, 'reviews'), where('status', '==', 'published'));

      const fetchCollection = async (q: Parameters<typeof getDocs>[0]) => {
        try {
          return await getDocsFromServer(q);
        } catch {
          return await getDocs(q);
        }
      };
      const fetchSingleDoc = async (ref: Parameters<typeof getDoc>[0]) => {
        try {
          return await getDocFromServer(ref);
        } catch {
          return await getDoc(ref);
        }
      };

      const [, catSnap, bannerSnap, settingsSnap, reviewsSnap] = await Promise.all([
        fetchProductsFromSupabase(),
        fetchCollection(collection(db, 'categories')),
        fetchCollection(collection(db, 'banners')),
        fetchSingleDoc(doc(db, 'settings', 'storeConfig')),
        fetchCollection(reviewsQuery),
      ]);

      if (!catSnap.empty) {
        const allowed = new Set<string>(CATEGORIES);
        const list = catSnap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<Category, 'id'>) }))
          .filter((c) => allowed.has(c.name))
          .sort((a, b) => a.sortOrder - b.sortOrder);
        if (list.length === CATEGORIES.length) {
          setCategories(list);
        }
      }

      if (!bannerSnap.empty) {
        const docSnap = bannerSnap.docs[0];
        setBanner({ id: docSnap.id, ...(docSnap.data() as Omit<Banner, 'id'>) });
      }

      if (settingsSnap.exists()) {
        const loaded = settingsSnap.data() as Partial<StoreSettings>;
        const normalizedPickupAddress = normalizeStorePickupAddress(loaded.pickupAddress);
        setSettings({
          ...DEFAULT_SETTINGS,
          ...loaded,
          pickupAddress: normalizedPickupAddress,
        });
        if (isAdmin && isLegacyStoreAddress(loaded.pickupAddress)) {
          await updateDoc(doc(db, 'settings', 'storeConfig'), {
            pickupAddress: STORE_ADDRESS,
            updatedAt: serverTimestamp(),
          });
        }
      } else if (isAdmin) {
        await setDoc(doc(db, 'settings', 'storeConfig'), {
          ...DEFAULT_SETTINGS,
          updatedAt: serverTimestamp(),
        });
        setSettings(DEFAULT_SETTINGS);
      }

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
      setReviews(
        reviewsSnap.docs
          .map((d) => ({
            status: 'published' as ReviewStatus,
            ...(d.data() as Omit<Review, 'id'>),
            id: d.id,
          }))
          .sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt))
      );

      if (user && user.emailVerified) {
        const ordersQuery = isAdmin
          ? collection(db, 'orders')
          : query(collection(db, 'orders'), where('userId', '==', user.uid));
        const ordersSnap = await fetchCollection(ordersQuery);
        const syncedOrders = ordersSnap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<Order, 'id'>) }))
          .filter((o) => !isDeletedStuckOrder(o))
          .map(normalizeLegacyOrder);
        setFirestoreOrders(syncedOrders);
      }

      if (!options?.silentToast) {
        showToast('Synced Products from Supabase & Settings from Cloud.', 'success');
      }
    } catch (error) {
      if (isFirestoreTransientOrQuotaError(error)) {
        showToast(
          isFirestoreQuotaError(error)
            ? 'Settings database daily quota reached — products remain live from Supabase.'
            : 'Database is offline — check your internet connection.',
          'info'
        );
        return;
      }
      handleFirestoreError(error, OperationType.GET, 'settings/storeConfig');
    } finally {
      setSyncingFromCloud(false);
    }
  }, [isAdmin, user, showToast, fetchProductsFromSupabase]);

  const migrateLocalDataToFirestore = useCallback(async (): Promise<MigrationResult | null> => {
    if (!isAdmin) {
      showToast('Only the store admin can migrate data to cloud.', 'error');
      return null;
    }

    setMigratingToCloud(true);
    try {
      const localProductsRaw = readLocalBackupJson<Product[]>(LEGACY_PRODUCTS_KEY);
      const localOrdersRaw = readLocalBackupJson<Order[]>(LEGACY_ORDERS_KEY);
      const localLastOrderRaw = readLocalBackupJson<Order>(LEGACY_LAST_ORDER_KEY);
      const localReviewsRaw = readLocalBackupJson<Review[]>(LEGACY_REVIEWS_KEY);
      const localSettingsRaw = readLocalBackupJson<Partial<StoreSettings>>(LEGACY_SETTINGS_KEY);
      const localCategoriesRaw = readLocalBackupJson<Category[]>(LEGACY_CATEGORIES_KEY);
      const localBannerRaw = readLocalBackupJson<Banner>(LEGACY_BANNER_KEY);

      const localProducts = (Array.isArray(localProductsRaw) ? localProductsRaw : []).filter(
        (p) => p && typeof p === 'object' && !DEMO_PRODUCT_IDS.has(String(p.id || ''))
      );

      // Combine local orders list + lastOrder backup, deduplicated locally
      const mergedOrdersMap = new Map<string, Order>();
      const pushLocalOrder = (ord: Order | null | undefined) => {
        if (!ord || typeof ord !== 'object') return;
        if (isDeletedStuckOrder(ord)) return;
        const oid = sanitizeId(ord.id || ord.orderNumber || `ord_${Date.now()}`);
        if (!mergedOrdersMap.has(oid)) {
          mergedOrdersMap.set(oid, { ...ord, id: oid });
        }
      };
      if (Array.isArray(localOrdersRaw)) {
        localOrdersRaw.forEach((o) => pushLocalOrder(o));
      }
      if (localLastOrderRaw) {
        pushLocalOrder(localLastOrderRaw);
      }
      const localOrdersList = Array.from(mergedOrdersMap.values());

      const localReviews = (Array.isArray(localReviewsRaw) ? localReviewsRaw : []).filter(
        (r) => r && typeof r === 'object' && r.productId
      );

      const foundAnyLocalData = Boolean(
        localProducts.length > 0 ||
          localOrdersList.length > 0 ||
          localReviews.length > 0 ||
          localSettingsRaw
      );

      const fetchServerCollection = async (colName: string) => {
        const refCol = collection(db, colName);
        try {
          return await getDocsFromServer(refCol);
        } catch {
          return await getDocs(refCol);
        }
      };
      const fetchServerDoc = async (colName: string, docId: string) => {
        const refDoc = doc(db, colName, docId);
        try {
          return await getDocFromServer(refDoc);
        } catch {
          return await getDoc(refDoc);
        }
      };

      const [existingProdSnap, existingOrdSnap, existingRevSnap, existingSettingsSnap, existingCatSnap, existingBannerSnap] =
        await Promise.all([
          fetchServerCollection('products'),
          fetchServerCollection('orders'),
          fetchServerCollection('reviews'),
          fetchServerDoc('settings', 'storeConfig'),
          fetchServerCollection('categories'),
          fetchServerCollection('banners'),
        ]);

      const existingProductIds = new Set(existingProdSnap.docs.map((d) => d.id));
      const existingOrderIds = new Set(existingOrdSnap.docs.map((d) => d.id));
      const existingOrderNumbers = new Set(
        existingOrdSnap.docs
          .map((d) => String((d.data() as { orderNumber?: string }).orderNumber || '').trim().toLowerCase())
          .filter(Boolean)
      );
      const existingReviewIds = new Set(existingRevSnap.docs.map((d) => d.id));

      let migratedProducts = 0;
      let skippedProducts = 0;
      let migratedOrders = 0;
      let skippedOrders = 0;
      let migratedReviews = 0;
      let skippedReviews = 0;
      let migratedSettings = false;
      let skippedSettings = false;

      // 1. Migrate Products
      for (const p of localProducts) {
        const id = sanitizeId(p.id || `prod_${Date.now()}_${Math.floor(Math.random() * 1000)}`);
        if (existingProductIds.has(id)) {
          skippedProducts += 1;
          continue;
        }
        const normalizedVariants = normalizeColorVariants(p.colorVariants).slice(0, 30);
        const computedColors =
          normalizedVariants.length > 0
            ? normalizedVariants.map((v) => v.name.slice(0, 40))
            : (Array.isArray(p.colors) ? p.colors.map(String) : []).slice(0, 30);
        const computedStock =
          normalizedVariants.length > 0
            ? normalizedVariants.reduce((sum, v) => sum + v.stock, 0)
            : Math.max(0, Number(p.stock) || 0);
        const rawImages = Array.isArray(p.images) ? p.images.filter((img) => typeof img === 'string' && img.length > 0) : [];
        let safeImages = rawImages.length > 0 ? rawImages.slice(0, 8) : [BRAND_LOGO_URL];

        const safeVariants = normalizedVariants.map((v) => ({ ...v }));
        const calcBytes = () =>
          safeImages.reduce((sum, img) => sum + img.length, 0) +
          safeVariants.reduce((sum, v) => sum + (v.image?.length || 0) + (v.swatchImage?.length || 0), 0);
        if (calcBytes() > 880000) {
          safeImages = safeImages.slice(0, 1);
        }

        const productPayload = {
          name: String(p.name || 'Untitled Product').trim().slice(0, 120) || 'Untitled Product',
          category: normalizeCategoryName(p.category),
          price: Math.max(0, Number(p.price) || 0),
          oldPrice: Math.max(0, Number(p.oldPrice ?? p.price) || 0),
          stock: computedStock,
          sizes: (Array.isArray(p.sizes) ? p.sizes.map((s) => String(s).slice(0, 30)) : []).slice(0, 12),
          colors: computedColors.slice(0, 30),
          colorVariants: safeVariants,
          images: safeImages,
          ...(() => {
            const rawRec = p as unknown as Record<string, unknown>;
            const v =
              typeof rawRec.videoUrl === 'string' && rawRec.videoUrl.trim()
                ? rawRec.videoUrl.trim().slice(0, 500)
                : typeof rawRec.video_url === 'string' && rawRec.video_url.trim()
                ? rawRec.video_url.trim().slice(0, 500)
                : '';
            return v ? { videoUrl: v } : {};
          })(),
          description: String(p.description || '').trim().slice(0, 2500),
          isFlashSale: Boolean(p.isFlashSale),
          isTrending: Boolean(p.isTrending),
          isBestSeller: Boolean(p.isBestSeller),
          isNewArrival: Boolean(p.isNewArrival),
          isVisible: p.isVisible !== undefined ? Boolean(p.isVisible) : true,
          ratingAvg: Math.min(5, Math.max(0, Number(p.ratingAvg ?? 5) || 0)),
          reviewCount: Math.max(0, Number(p.reviewCount ?? 0) || 0),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };

        await setDoc(doc(db, 'products', id), productPayload);
        existingProductIds.add(id);
        migratedProducts += 1;
      }

      // 2. Migrate Orders
      const allowedDeliveryMethods: DeliveryMethod[] = [
        'Pick up in store',
        'Ifo / Sango Delivery',
        'Waybill (outside Ogun State)',
        'Door Delivery',
        'Pickup',
      ];
      const allowedOrderStatuses: OrderStatus[] = [
        'Ordered',
        'Processing',
        'Shipped',
        'Out for Delivery',
        'Ready for Pickup',
        'Picked Up',
        'Delivered',
        'Cancelled',
      ];
      const allowedPaymentStatuses: PaymentStatus[] = [
        'Awaiting Verification',
        'Paid - Bank Transfer',
        'Paid - Paystack',
        'Payment Rejected',
        'Paid',
      ];

      for (const o of localOrdersList) {
        const orderId = sanitizeId(o.id || o.orderNumber || `ord_${Date.now()}_${Math.floor(Math.random() * 1000)}`);
        const orderNumber =
          String(o.orderNumber || orderId).trim().slice(0, 40) ||
          `HOO-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;

        if (
          existingOrderIds.has(orderId) ||
          existingOrderNumbers.has(orderNumber.toLowerCase())
        ) {
          skippedOrders += 1;
          continue;
        }

        const safePhoneRaw = String(o.customerPhone || '').trim().slice(0, 40);
        const safePhone = safePhoneRaw.length >= 5 ? safePhoneRaw : '0000000000';
        const safeDeliveryMethod: DeliveryMethod = allowedDeliveryMethods.includes(o.deliveryMethod)
          ? o.deliveryMethod
          : 'Door Delivery';
        const isPaystack = isPaystackOrder(o);
        const safePaymentMethod: PaymentMethod = isPaystack ? 'Paystack' : 'Bank Transfer';
        const safePaymentStatus: PaymentStatus = allowedPaymentStatuses.includes(o.paymentStatus)
          ? isPaystack && o.paymentStatus !== 'Payment Rejected'
            ? 'Paid'
            : o.paymentStatus
          : isPaystack
          ? 'Paid'
          : 'Awaiting Verification';
        const safeStatus: OrderStatus = allowedOrderStatuses.includes(o.status) ? o.status : 'Ordered';
        const rawUserId = String(o.userId || '').trim();
        const safeUserId =
          rawUserId && /^[a-zA-Z0-9_\-]+$/.test(rawUserId) && rawUserId.length <= 128
            ? rawUserId
            : 'guest';

        const mappedItems: OrderItem[] =
          Array.isArray(o.items) && o.items.length > 0
            ? o.items.slice(0, 50).map((it) => ({
                productId: String(it.productId || 'migrated_item'),
                name: String(it.name || 'Order Item'),
                image: String(it.image || BRAND_LOGO_URL),
                price: Math.max(0, Number(it.price) || 0),
                size: String(it.size || 'One Size'),
                color: String(it.color || 'Default'),
                quantity: Math.max(1, Math.floor(Number(it.quantity) || 1)),
              }))
            : [
                {
                  productId: 'migrated_item',
                  name: 'Migrated Order Item',
                  image: BRAND_LOGO_URL,
                  price: Math.max(0, Number(o.total) || 0),
                  size: 'One Size',
                  color: 'Default',
                  quantity: 1,
                },
              ];

        const subtotal = Math.max(0, Number(o.subtotal ?? o.total ?? 0) || 0);
        const deliveryFee = Math.max(0, Number(o.deliveryFee ?? 0) || 0);
        const waybillFee = Math.max(0, Number(o.waybillFee ?? 0) || 0);
        const total = Math.max(0, Number(o.total ?? subtotal + deliveryFee + waybillFee) || 0);

        const orderFieldsForTracking = {
          orderNumber,
          userId: safeUserId,
          customerName: String(o.customerName || 'Customer').trim().slice(0, 120) || 'Customer',
          customerEmail:
            String(o.customerEmail || 'customer@houseofomotuns.com').trim().slice(0, 140) ||
            'customer@houseofomotuns.com',
          customerPhone: safePhone,
          address: (
            safeDeliveryMethod === 'Pick up in store' || safeDeliveryMethod === 'Pickup'
              ? normalizeStorePickupAddress(o.address || settings.pickupAddress)
              : String(o.address || settings.pickupAddress || 'Store Pickup').trim()
          ).slice(0, 500) || STORE_ADDRESS,
          city: String(
            (safeDeliveryMethod === 'Pick up in store' || safeDeliveryMethod === 'Pickup') &&
              isLegacyStoreAddress(o.address)
              ? 'Ojokoro'
              : o.city || 'Lagos'
          )
            .trim()
            .slice(0, 100) || 'Lagos',
          state: String(
            (safeDeliveryMethod === 'Pick up in store' || safeDeliveryMethod === 'Pickup') &&
              isLegacyStoreAddress(o.address)
              ? 'Lagos'
              : o.state || 'Lagos'
          )
            .trim()
            .slice(0, 100) || 'Lagos',
          deliveryMethod: safeDeliveryMethod,
          paymentMethod: safePaymentMethod,
          paymentStatus: safePaymentStatus,
          ...(typeof o.paidAt === 'string' && o.paidAt.trim()
            ? { paidAt: o.paidAt.trim().slice(0, 60) }
            : {}),
          status: safeStatus,
          items: mappedItems,
          subtotal,
          deliveryFee,
          ...(waybillFee > 0 ? { waybillFee } : {}),
          total,
          ...(o.recipientIsMe !== undefined ? { recipientIsMe: Boolean(o.recipientIsMe) } : {}),
          ...(typeof o.recipientName === 'string' && o.recipientName.trim()
            ? { recipientName: o.recipientName.trim().slice(0, 100) }
            : {}),
          ...(typeof o.recipientPhone === 'string' && o.recipientPhone.trim()
            ? { recipientPhone: o.recipientPhone.trim().slice(0, 30) }
            : {}),
          ...(typeof o.orderNote === 'string' && o.orderNote.trim()
            ? { orderNote: o.orderNote.trim().slice(0, 500) }
            : {}),
          ...(typeof o.receiptImage === 'string' && o.receiptImage.trim()
            ? { receiptImage: o.receiptImage.slice(0, 850000) }
            : {}),
          ...(typeof o.paymentRejectionReason === 'string' && o.paymentRejectionReason.trim()
            ? { paymentRejectionReason: o.paymentRejectionReason.trim().slice(0, 300) }
            : {}),
          ...(o.stockState === 'deducted' || o.stockState === 'restored'
            ? { stockState: o.stockState }
            : {}),
        };

        await setDoc(doc(db, 'orders', orderId), {
          ...orderFieldsForTracking,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        try {
          const trackingKey = makeTrackingLookupKey(
            'ordnum',
            orderFieldsForTracking.orderNumber,
            orderFieldsForTracking.customerEmail
          );
          const trackingSnap = await getDoc(doc(db, 'orderTracking', trackingKey));
          if (!trackingSnap.exists()) {
            await setDoc(doc(db, 'orderTracking', trackingKey), {
              ...orderFieldsForTracking,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }
        } catch {
          // Non-fatal if tracking doc already exists
        }

        existingOrderIds.add(orderId);
        existingOrderNumbers.add(orderNumber.toLowerCase());
        migratedOrders += 1;
      }

      // 3. Migrate Reviews
      for (const r of localReviews) {
        const reviewId = sanitizeId(
          r.id || `rev_${r.productId}_${r.userId || 'user'}_${Date.now()}`
        );
        if (existingReviewIds.has(reviewId)) {
          skippedReviews += 1;
          continue;
        }
        const productId = sanitizeId(r.productId || 'general');
        const reviewerId = sanitizeId(r.userId || user?.uid || 'migrated_customer');
        const hasAdminReply = typeof r.adminReply === 'string' && r.adminReply.trim().length > 0;
        const reviewPayload = {
          productId,
          userId: reviewerId,
          userName: String(r.userName || 'Verified Customer').trim().slice(0, 80) || 'Customer',
          rating: Math.min(5, Math.max(1, Math.round(Number(r.rating) || 5))),
          comment: String(r.comment || 'Great product!').trim().slice(0, 1000) || 'Great product!',
          verifiedPurchase: Boolean(r.verifiedPurchase ?? true),
          status: (r.status === 'hidden' ? 'hidden' : 'published') as ReviewStatus,
          ...(hasAdminReply ? { adminReply: r.adminReply!.trim().slice(0, 500) } : {}),
          createdAt: serverTimestamp(),
          ...(hasAdminReply || r.updatedAt ? { updatedAt: serverTimestamp() } : {}),
        };

        await setDoc(doc(db, 'reviews', reviewId), reviewPayload);
        existingReviewIds.add(reviewId);
        migratedReviews += 1;
      }

      // 4. Migrate Settings (if local settings exist and settings/storeConfig does not yet exist in Firestore)
      if (localSettingsRaw && typeof localSettingsRaw === 'object') {
        if (existingSettingsSnap.exists()) {
          skippedSettings = true;
        } else {
          const mergedSettings: StoreSettings = {
            storeName: String(localSettingsRaw.storeName || DEFAULT_SETTINGS.storeName).trim().slice(0, 80),
            slogan: String(localSettingsRaw.slogan || DEFAULT_SETTINGS.slogan).trim().slice(0, 120),
            contactEmail: String(localSettingsRaw.contactEmail || DEFAULT_SETTINGS.contactEmail).trim().slice(0, 120),
            whatsappNumber: String(localSettingsRaw.whatsappNumber || DEFAULT_SETTINGS.whatsappNumber).trim().slice(0, 30),
            instagramHandle: String(localSettingsRaw.instagramHandle || DEFAULT_SETTINGS.instagramHandle).trim().slice(0, 60),
            tiktokHandle: String(localSettingsRaw.tiktokHandle || DEFAULT_SETTINGS.tiktokHandle).trim().slice(0, 60),
            freeDeliveryThreshold: Math.max(
              0,
              Number(localSettingsRaw.freeDeliveryThreshold ?? DEFAULT_SETTINGS.freeDeliveryThreshold) || 0
            ),
            lagosDeliveryFee: Math.max(
              0,
              Number(localSettingsRaw.lagosDeliveryFee ?? DEFAULT_SETTINGS.lagosDeliveryFee) || 0
            ),
            interstateDeliveryFee: Math.max(
              0,
              Number(localSettingsRaw.interstateDeliveryFee ?? DEFAULT_SETTINGS.interstateDeliveryFee) || 0
            ),
            pickupAddress: normalizeStorePickupAddress(localSettingsRaw.pickupAddress).slice(0, 240),
            bankName: String(localSettingsRaw.bankName || DEFAULT_SETTINGS.bankName).trim().slice(0, 80),
            bankAccountName: String(localSettingsRaw.bankAccountName || DEFAULT_SETTINGS.bankAccountName).trim().slice(0, 100),
            bankAccountNumber: String(localSettingsRaw.bankAccountNumber || DEFAULT_SETTINGS.bankAccountNumber).trim().slice(0, 30),
          };
          await setDoc(doc(db, 'settings', 'storeConfig'), {
            ...mergedSettings,
            updatedAt: serverTimestamp(),
          });
          migratedSettings = true;
        }
      }

      // Optional: Migrate local categories & banner if Firestore doesn't have them yet
      if (Array.isArray(localCategoriesRaw) && localCategoriesRaw.length > 0 && existingCatSnap.empty) {
        for (const cat of localCategoriesRaw) {
          if (!cat || !cat.name) continue;
          const catId = sanitizeId(cat.id || cat.slug || cat.name);
          await setDoc(doc(db, 'categories', catId), {
            name: String(cat.name).slice(0, 60),
            slug: String(cat.slug || 'category').toLowerCase().replace(/[^a-z0-9-]+/g, '-').slice(0, 60) || 'category',
            image: String(cat.image || BRAND_LOGO_URL).slice(0, 250000),
            description: String(cat.description || '').slice(0, 300),
            sortOrder: Number(cat.sortOrder ?? 0) || 0,
            isVisible: Boolean(cat.isVisible ?? true),
            updatedAt: serverTimestamp(),
          });
        }
      }
      if (localBannerRaw && typeof localBannerRaw === 'object' && existingBannerSnap.empty) {
        const bannerId = sanitizeId(localBannerRaw.id || 'hero-main');
        await setDoc(doc(db, 'banners', bannerId), {
          title: String(localBannerRaw.title || DEFAULT_BANNER.title).slice(0, 120),
          subtitle: String(localBannerRaw.subtitle || DEFAULT_BANNER.subtitle).slice(0, 240),
          ctaText: String(localBannerRaw.ctaText || DEFAULT_BANNER.ctaText).slice(0, 40),
          image: String(localBannerRaw.image || DEFAULT_BANNER.image).slice(0, 300000),
          ...(localBannerRaw.flashSaleEndAt
            ? { flashSaleEndAt: String(localBannerRaw.flashSaleEndAt).slice(0, 60) }
            : {}),
          isActive: Boolean(localBannerRaw.isActive ?? true),
          updatedAt: serverTimestamp(),
        });
      }

      // Refresh live Firestore state cleanly (localStorage remains untouched as backup)
      await syncFromFirestore({ silentToast: true });

      const result: MigrationResult = {
        migratedProducts,
        skippedProducts,
        migratedOrders,
        skippedOrders,
        migratedReviews,
        skippedReviews,
        migratedSettings,
        skippedSettings,
        foundAnyLocalData,
      };

      showToast(
        `Migrated ${migratedProducts} Products, ${migratedOrders} Orders to Cloud Successfully`,
        'success'
      );
      return result;
    } catch (error) {
      if (isFirestoreTransientOrQuotaError(error)) {
        showToast(
          isFirestoreQuotaError(error)
            ? 'Database daily quota reached — local backup is safe; please retry later.'
            : 'Database is offline — local backup is safe; connect and retry.',
          'error'
        );
        return null;
      }
      showToast('Migration failed — local backup was NOT deleted.', 'error');
      handleFirestoreError(error, OperationType.WRITE, 'migration');
    } finally {
      setMigratingToCloud(false);
    }
  }, [isAdmin, user, settings.pickupAddress, syncFromFirestore, showToast]);

  // Authenticated Subscriptions: Orders, Wishlist, Cart
  useEffect(() => {
    if (!user || !user.emailVerified) {
      setFirestoreOrders([]);
      return;
    }

    const ordersQuery = isAdmin
      ? collection(db, 'orders')
      : query(collection(db, 'orders'), where('userId', '==', user.uid));

    const unsubOrders = onSnapshot(
      ordersQuery,
      (snap) => {
        const allRaw = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Order, 'id'>) }));

        // Permanently delete ONLY the 2 stuck orders (HOO-2026-3580 & HOO-2026-6130) from Firestore when Admin is active
        const stuckDocs = allRaw.filter((o) => isDeletedStuckOrder(o));
        if (isAdmin && !quotaHitRef.current) {
          if (stuckDocs.length > 0 || !purgedStuckOrdersRef.current) {
            purgedStuckOrdersRef.current = true;
            const cleanupBatch = writeBatch(db);
            DELETED_STUCK_ORDER_IDS.forEach((stuckId) => {
              cleanupBatch.delete(doc(db, 'orders', stuckId));
            });
            DELETED_STUCK_TRACKING_KEYS.forEach((trackingKey) => {
              cleanupBatch.delete(doc(db, 'orderTracking', trackingKey));
            });
            stuckDocs.forEach((stuckOrder) => {
              cleanupBatch.delete(doc(db, 'orders', stuckOrder.id));
              if (stuckOrder.orderNumber && stuckOrder.customerEmail) {
                cleanupBatch.delete(
                  doc(
                    db,
                    'orderTracking',
                    makeTrackingLookupKey('ordnum', stuckOrder.orderNumber, stuckOrder.customerEmail)
                  )
                );
              }
            });
            cleanupBatch.commit().catch(() => {
              // Ignore offline/quota errors; UI already excludes only these 2 stuck orders
            });
          }
        }

        const rawList = allRaw.filter((o) => !isDeletedStuckOrder(o));
        const list = rawList.map(normalizeLegacyOrder);
        setFirestoreOrders(list);

        if (isAdmin && !quotaHitRef.current) {
          rawList.forEach((rawOrder) => {
            const needsPaystackSync =
              (rawOrder.paymentStatus === 'Paid - Paystack' ||
                (isPaystackOrder(rawOrder) && rawOrder.paymentStatus === 'Awaiting Verification')) &&
              !syncedPaystackOrdersRef.current.has(rawOrder.id);
            if (needsPaystackSync) {
              syncedPaystackOrdersRef.current.add(rawOrder.id);
              const paidAt =
                rawOrder.paidAt ||
                (typeof rawOrder.createdAt === 'string'
                  ? rawOrder.createdAt
                  : new Date().toISOString());
              void updateDoc(doc(db, 'orders', rawOrder.id), {
                paymentStatus: 'Paid',
                paidAt,
                updatedAt: serverTimestamp(),
              }).catch(() => {});
            }
          });
        }
      },
      (error) => {
        handleTransientOrQuotaListenerError(error, OperationType.LIST, 'orders');
      }
    );

    const unsubWishlist = onSnapshot(
      collection(db, 'users', user.uid, 'wishlist'),
      (snap) => {
        if (!snap.empty) {
          setWishlistIds(snap.docs.map((d) => d.id));
        }
      },
      (error) => {
        handleTransientOrQuotaListenerError(error, OperationType.LIST, `users/${user.uid}/wishlist`);
      }
    );

    const unsubCart = onSnapshot(
      collection(db, 'users', user.uid, 'cart'),
      (snap) => {
        if (!snap.empty) {
          setRawCart(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<CartItem, 'id'>) })));
        }
      },
      (error) => {
        handleTransientOrQuotaListenerError(error, OperationType.LIST, `users/${user.uid}/cart`);
      }
    );

    return () => {
      unsubOrders();
      unsubWishlist();
      unsubCart();
    };
  }, [user, isAdmin, handleTransientOrQuotaListenerError]);

  // Auth Methods
  const signInWithGoogle = useCallback(async () => {
    try {
      await signInWithPopup(auth, googleProvider);
      setShowWelcomeModal(true);
      showToast('Signed in to House of Omotuns', 'success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Google Sign-In failed';
      showToast(msg, 'error');
      throw err;
    }
  }, [showToast]);

  const signInWithEmail = useCallback(
    async (email: string, password: string) => {
      try {
        await signInWithEmailAndPassword(auth, email.trim(), password);
        setShowWelcomeModal(true);
        showToast('Welcome back!', 'success');
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Email sign-in failed';
        showToast(msg, 'error');
        throw err;
      }
    },
    [showToast]
  );

  const signUpWithEmail = useCallback(
    async (name: string, email: string, password: string) => {
      try {
        const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
        await updateAuthProfile(cred.user, { displayName: name.trim() });
        await sendEmailVerification(cred.user);
        setShowWelcomeModal(true);
        showToast('Account created! Please check your email to verify your account.', 'info');
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Sign-up failed';
        showToast(msg, 'error');
        throw err;
      }
    },
    [showToast]
  );

  const resendVerificationEmail = useCallback(async () => {
    if (!auth.currentUser) return;
    await sendEmailVerification(auth.currentUser);
    showToast('Verification email sent. Please check your inbox.', 'info');
  }, [showToast]);

  const logout = useCallback(async () => {
    await signOut(auth);
    setRoute((prev) => (prev === 'admin' ? 'home' : prev));
    showToast('Signed out', 'info');
  }, [showToast]);

  const saveUserProfile = useCallback(
    async (updates: Partial<UserProfile>) => {
      if (!user || !user.emailVerified) {
        showToast('Please verify and sign in to save profile details.', 'error');
        return;
      }
      const refDoc = doc(db, 'users', user.uid);
      const payload = {
        displayName: updates.displayName ?? userProfile?.displayName ?? user.displayName ?? 'Customer',
        phone: updates.phone ?? userProfile?.phone ?? '',
        defaultAddress: updates.defaultAddress ?? userProfile?.defaultAddress ?? '',
        defaultCity: updates.defaultCity ?? userProfile?.defaultCity ?? '',
        defaultState: updates.defaultState ?? userProfile?.defaultState ?? 'Lagos',
        updatedAt: serverTimestamp(),
      };
      try {
        await updateDoc(refDoc, payload);
        setUserProfile((prev) => (prev ? { ...prev, ...payload } : prev));
        showToast('Profile saved', 'success');
      } catch (error) {
        if (isFirestoreTransientOrQuotaError(error)) {
          showToast('Profile saved locally — database sync paused due to daily quota.', 'info');
          return;
        }
        handleFirestoreError(error, OperationType.UPDATE, `users/${user.uid}`);
      }
    },
    [user, userProfile, showToast]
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
      setRawCart((prev) => {
        const idx = prev.findIndex((c) => c.id === itemId);
        if (idx >= 0) {
          const clone = [...prev];
          clone[idx] = newItem;
          return clone;
        }
        return [...prev, newItem];
      });
      showToast(`${product.name}${color ? ` (${color})` : ''} added to bag`, 'success');

      if (user && user.emailVerified) {
        try {
          await setDoc(doc(db, 'users', user.uid, 'cart', itemId), {
            productId: newItem.productId,
            name: newItem.name,
            image: newItem.image,
            price: newItem.price,
            size: newItem.size,
            color: newItem.color,
            quantity: newItem.quantity,
            updatedAt: serverTimestamp(),
          });
        } catch (error) {
          if (isFirestoreTransientOrQuotaError(error)) return;
          handleFirestoreError(error, OperationType.WRITE, `users/${user.uid}/cart/${itemId}`);
        }
      }
    },
    [cart, user, showToast]
  );

  const updateCartQuantity = useCallback(
    async (itemId: string, quantity: number) => {
      if (quantity <= 0) {
        setRawCart((prev) => prev.filter((c) => c.id !== itemId));
        if (user && user.emailVerified) {
          try {
            await deleteDoc(doc(db, 'users', user.uid, 'cart', itemId));
          } catch (error) {
            if (isFirestoreTransientOrQuotaError(error)) return;
            handleFirestoreError(error, OperationType.DELETE, `users/${user.uid}/cart/${itemId}`);
          }
        }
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
      setRawCart((prev) => prev.map((c) => (c.id === itemId ? { ...c, quantity: clamped } : c)));
      if (user && user.emailVerified) {
        try {
          await setDoc(doc(db, 'users', user.uid, 'cart', itemId), {
            productId: target.productId,
            name: target.name,
            image: target.image,
            price: target.price,
            size: target.size,
            color: target.color,
            quantity: clamped,
            updatedAt: serverTimestamp(),
          });
        } catch (error) {
          if (isFirestoreTransientOrQuotaError(error)) return;
          handleFirestoreError(error, OperationType.WRITE, `users/${user.uid}/cart/${itemId}`);
        }
      }
    },
    [cart, products, user, showToast]
  );

  const removeFromCart = useCallback(
    async (itemId: string) => {
      setRawCart((prev) => prev.filter((c) => c.id !== itemId));
      showToast('Removed from bag', 'info');
      if (user && user.emailVerified) {
        try {
          await deleteDoc(doc(db, 'users', user.uid, 'cart', itemId));
        } catch (error) {
          if (isFirestoreTransientOrQuotaError(error)) return;
          handleFirestoreError(error, OperationType.DELETE, `users/${user.uid}/cart/${itemId}`);
        }
      }
    },
    [user, showToast]
  );

  const clearCart = useCallback(async () => {
    const currentItems = [...rawCart];
    setRawCart([]);
    if (user && user.emailVerified && currentItems.length > 0) {
      const batch = writeBatch(db);
      currentItems.forEach((item) => {
        batch.delete(doc(db, 'users', user.uid, 'cart', item.id));
      });
      try {
        await batch.commit();
      } catch (error) {
        if (isFirestoreTransientOrQuotaError(error)) return;
        handleFirestoreError(error, OperationType.DELETE, `users/${user.uid}/cart`);
      }
    }
  }, [rawCart, user]);

  const toggleWishlist = useCallback(
    async (productId: string) => {
      const exists = wishlistIds.includes(productId);
      setWishlistIds((prev) => (exists ? prev.filter((id) => id !== productId) : [...prev, productId]));
      showToast(exists ? 'Removed from wishlist' : 'Saved to wishlist', 'info');

      if (user && user.emailVerified) {
        const cleanId = sanitizeId(productId);
        try {
          if (exists) {
            await deleteDoc(doc(db, 'users', user.uid, 'wishlist', cleanId));
          } else {
            await setDoc(doc(db, 'users', user.uid, 'wishlist', cleanId), {
              productId: cleanId,
              addedAt: serverTimestamp(),
            });
          }
        } catch (error) {
          if (isFirestoreTransientOrQuotaError(error)) return;
          handleFirestoreError(error, OperationType.WRITE, `users/${user.uid}/wishlist/${cleanId}`);
        }
      }
    },
    [wishlistIds, user, showToast]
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

  // Orders come exclusively from Firestore `orders` collection (real-time onSnapshot)
  const orders = useMemo<Order[]>(
    () => firestoreOrders.filter((o) => !isDeletedStuckOrder(o)).map(normalizeLegacyOrder),
    [firestoreOrders]
  );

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
            .update({
              stock: updatedProduct.stock,
            })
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

  // Orders & Reviews
  const writeTrackingDocs = useCallback(
    async (
      orderPayload: {
        orderNumber: string;
        userId: string;
        customerName: string;
        customerEmail: string;
        customerPhone: string;
        address: string;
        city: string;
        state: string;
        deliveryMethod: DeliveryMethod;
        paymentMethod: PaymentMethod;
        paymentStatus: PaymentStatus;
        paidAt?: string;
        status: OrderStatus;
        items: Order['items'];
        subtotal: number;
        deliveryFee: number;
        waybillFee?: number;
        total: number;
        recipientIsMe?: boolean;
        recipientName?: string;
        recipientPhone?: string;
        orderNote?: string;
        receiptImage?: string;
        paymentRejectionReason?: string;
        stockState?: 'deducted' | 'restored';
      },
      isCreate: boolean
    ) => {
      const key = makeTrackingLookupKey('ordnum', orderPayload.orderNumber, orderPayload.customerEmail);
      const refDoc = doc(db, 'orderTracking', key);
      try {
        if (isCreate) {
          await setDoc(refDoc, {
            ...orderPayload,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } else {
          const snap = await getDoc(refDoc);
          if (snap.exists()) {
            await updateDoc(refDoc, {
              status: orderPayload.status,
              paymentStatus: orderPayload.paymentStatus,
              ...(orderPayload.paidAt ? { paidAt: orderPayload.paidAt } : {}),
              ...(orderPayload.paymentRejectionReason !== undefined
                ? { paymentRejectionReason: orderPayload.paymentRejectionReason }
                : {}),
              ...(orderPayload.stockState ? { stockState: orderPayload.stockState } : {}),
              updatedAt: serverTimestamp(),
            });
          } else {
            await setDoc(refDoc, {
              ...orderPayload,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }
        }
      } catch {
        // Do not block checkout if secondary lookup doc write fails
      }
    },
    []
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

      // Validate per-color (and per-size) stock before creating the order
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
      const isPickup = payload.deliveryMethod === 'Pick up in store' || payload.deliveryMethod === 'Pickup';
      const deliveryFee = calculateDeliveryFee(subtotal, payload.state, payload.deliveryMethod);
      const waybillFee = calculateWaybillFee(payload.deliveryMethod);
      const total = subtotal + deliveryFee + waybillFee;
      const orderId = sanitizeId(`ord_${Date.now()}_${Math.floor(Math.random() * 9000 + 1000)}`);
      const orderNumber = `HOO-${new Date().getFullYear()}-${String(Math.floor(1000 + Math.random() * 9000))}`;
      const nowIso = new Date().toISOString();
      const ownerId = user && user.emailVerified ? user.uid : 'guest';

      const baseOrderFields = {
        orderNumber: orderNumber.slice(0, 40),
        userId: ownerId,
        customerName: payload.customerName.trim().slice(0, 100),
        customerEmail: payload.customerEmail.trim().slice(0, 120),
        customerPhone: payload.customerPhone.trim().slice(0, 30),
        address: (isPickup ? normalizeStorePickupAddress(settings.pickupAddress) : payload.address.trim()).slice(0, 300),
        city: (isPickup ? 'Ojokoro' : payload.city.trim()).slice(0, 80),
        state: (isPickup ? 'Lagos' : payload.state).slice(0, 80),
        deliveryMethod: payload.deliveryMethod,
        paymentMethod: 'Bank Transfer' as PaymentMethod,
        paymentStatus: 'Awaiting Verification' as PaymentStatus,
        status: 'Ordered' as OrderStatus,
        items: cart.slice(0, 50).map((item) => ({
          productId: item.productId,
          name: item.name,
          image: item.image,
          price: item.price,
          size: item.size,
          color: item.color,
          quantity: item.quantity,
        })),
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
        stockState: 'deducted' as const,
      };

      try {
        await setDoc(doc(db, 'orders', orderId), {
          ...baseOrderFields,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        await writeTrackingDocs(baseOrderFields, true);
      } catch (error) {
        if (isFirestoreTransientOrQuotaError(error)) {
          throw new Error(
            isFirestoreQuotaError(error)
              ? 'Database daily quota reached — please try again shortly.'
              : 'Unable to reach cloud database. Check your connection and try again.'
          );
        }
        handleFirestoreError(error, OperationType.CREATE, `orders/${orderId}`);
      }

      const savedOrder: Order = {
        id: orderId,
        ...baseOrderFields,
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      setLastOrder(savedOrder);

      // Reduce stock ONLY for the ordered colors (and sizes) right when order is placed
      await applyOrderStockChange(savedOrder.items, 'deduct');

      await clearCart();
      void dispatchOrderConfirmationEmail(savedOrder);

      return savedOrder;
    },
    [
      user,
      cart,
      products,
      cartSubtotal,
      calculateDeliveryFee,
      calculateWaybillFee,
      settings.pickupAddress,
      writeTrackingDocs,
      applyOrderStockChange,
      clearCart,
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
        showToast(
          `Order confirmation email prepared & copied for ${order.customerEmail}`,
          'success'
        );
      } else {
        showToast(
          `Order confirmation ready for ${order.customerEmail}`,
          'info'
        );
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
        return cleanEmail ? o.customerEmail.toLowerCase() === cleanEmail : false;
      });
      if (fromMemory) return normalizeLegacyOrder(fromMemory);

      if (cleanEmail) {
        const key = makeTrackingLookupKey('ordnum', cleanCode, cleanEmail);
        const trackingRef = doc(db, 'orderTracking', key);
        try {
          const snap = await getDocFromServer(trackingRef).catch(() => getDoc(trackingRef));
          if (snap.exists()) {
            const found = { id: snap.id, ...(snap.data() as Omit<Order, 'id'>) };
            if (isDeletedStuckOrder(found)) return null;
            return normalizeLegacyOrder(found);
          }
        } catch {
          // ignore network errors during lookup
        }
      }

      return null;
    },
    [orders, isAdmin, user]
  );

  const fetchAllReviews = useCallback(async () => {
    try {
      const revQuery = isAdmin
        ? collection(db, 'reviews')
        : query(collection(db, 'reviews'), where('status', '==', 'published'));
      const snap = await getDocs(revQuery);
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
      const revList = snap.docs
        .map((d) => ({
          status: 'published' as ReviewStatus,
          ...(d.data() as Omit<Review, 'id'>),
          id: d.id,
        }))
        .sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt));
      setReviews(revList);
    } catch (error) {
      if (isFirestoreTransientOrQuotaError(error)) {
        return;
      }
      handleFirestoreError(error, OperationType.LIST, 'reviews');
    }
  }, [isAdmin]);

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

      const newReview: Review = {
        id: reviewId,
        productId: sanitizeId(productId),
        userId: user.uid,
        userName: (userProfile?.displayName || user.displayName || 'Omotuns Shopper').slice(0, 80),
        rating: clampedRating,
        comment: cleanComment,
        verifiedPurchase: hasPurchased,
        status: 'published',
        createdAt: new Date().toISOString(),
      };

      try {
        await setDoc(doc(db, 'reviews', reviewId), {
          productId: newReview.productId,
          userId: newReview.userId,
          userName: newReview.userName,
          rating: newReview.rating,
          comment: newReview.comment,
          verifiedPurchase: newReview.verifiedPurchase,
          status: 'published',
          createdAt: serverTimestamp(),
        });
        setReviews((prev) => [newReview, ...prev.filter((r) => r.id !== reviewId)]);
        showToast('Thank you! Your review has been posted.', 'success');
      } catch (error) {
        if (isFirestoreTransientOrQuotaError(error)) {
          showToast('Review could not be posted while database quota is full.', 'error');
          return;
        }
        handleFirestoreError(error, OperationType.CREATE, `reviews/${reviewId}`);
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
        await updateDoc(doc(db, 'reviews', reviewId), {
          status: nextStatus,
          adminReply: nextReply,
          updatedAt: serverTimestamp(),
        });
        setReviews((prev) =>
          prev.map((r) =>
            r.id === reviewId
              ? {
                  ...r,
                  status: nextStatus,
                  adminReply: nextReply,
                  updatedAt: nowIso,
                }
              : r
          )
        );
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
      } catch (error) {
        if (isFirestoreTransientOrQuotaError(error)) {
          showToast('Could not update review while database quota is full.', 'error');
          return;
        }
        handleFirestoreError(error, OperationType.UPDATE, `reviews/${reviewId}`);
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
        await deleteDoc(doc(db, 'reviews', reviewId));
        setReviews((prev) => prev.filter((r) => r.id !== reviewId));
        showToast('Review deleted.', 'info');
      } catch (error) {
        if (isFirestoreTransientOrQuotaError(error)) {
          showToast('Could not delete review while database quota is full.', 'error');
          return;
        }
        handleFirestoreError(error, OperationType.DELETE, `reviews/${reviewId}`);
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
        return [...prepared.filter((p) => !prev.some((old) => old.id === p.id)), ...prev.map((old) => existingMap.get(old.id) || old)];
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
          .update({
            stock: computedStock,
          })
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
        const { error } = await writeClient
          .from('products')
          .delete()
          .eq('id', productId);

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
          .update({
            is_active: nextActive,
          })
          .eq('id', product.id);

        if (error) {
          throw new Error(error.message || 'Could not update product visibility.');
        }

        setSupabaseProducts((prev) =>
          prev.map((p) =>
            p.id === product.id ? { ...p, isVisible: nextActive } : p
          )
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
      try {
        await setDoc(doc(db, 'categories', category.id), {
          name: category.name,
          slug: category.slug,
          image: category.image,
          description: category.description,
          sortOrder: category.sortOrder,
          isVisible: category.isVisible,
          updatedAt: serverTimestamp(),
        });
        setCategories((prev) => prev.map((c) => (c.id === category.id ? category : c)));
        showToast(`${category.name} category updated`, 'success');
      } catch (error) {
        if (isFirestoreTransientOrQuotaError(error)) {
          showToast('Database is offline or quota exceeded — try again later.', 'error');
          return;
        }
        handleFirestoreError(error, OperationType.UPDATE, `categories/${category.id}`);
      }
    },
    [isAdmin, showToast]
  );

  const saveBanner = useCallback(
    async (nextBanner: Banner) => {
      if (!isAdmin) return;
      const id = sanitizeId(nextBanner.id || 'hero-main');
      try {
        await setDoc(doc(db, 'banners', id), {
          title: nextBanner.title,
          subtitle: nextBanner.subtitle,
          ctaText: nextBanner.ctaText,
          image: nextBanner.image,
          flashSaleEndAt: nextBanner.flashSaleEndAt || '',
          isActive: nextBanner.isActive,
          updatedAt: serverTimestamp(),
        });
        setBanner(nextBanner);
        showToast('Hero banner updated', 'success');
      } catch (error) {
        if (isFirestoreTransientOrQuotaError(error)) {
          showToast('Database is offline or quota exceeded — try again later.', 'error');
          return;
        }
        handleFirestoreError(error, OperationType.WRITE, `banners/${id}`);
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
          const code = String((error as { code?: string }).code || '');
          if (
            code === 'PGRST205' ||
            code === '42P01' ||
            error.message.toLowerCase().includes('schema cache') ||
            error.message.toLowerCase().includes('does not exist')
          ) {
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
          const code = String((error as { code?: string }).code || '');
          if (
            code === 'PGRST205' ||
            code === '42P01' ||
            error.message.toLowerCase().includes('schema cache') ||
            error.message.toLowerCase().includes('does not exist')
          ) {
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
          return [...savedPromos.filter((sp) => !prev.some((o) => o.id === sp.id)), ...prev.map((o) => map.get(o.id) || o)];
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
          const code = String((error as { code?: string }).code || '');
          if (code === 'PGRST205' || code === '42P01') {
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
          const code = String((error as { code?: string }).code || '');
          if (code === 'PGRST205' || code === '42P01') {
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

  const saveSettings = useCallback(
    async (nextSettings: StoreSettings) => {
      if (!isAdmin) return;
      const sanitized: StoreSettings = {
        storeName: nextSettings.storeName.trim().slice(0, 80) || 'House of Omotuns',
        slogan: (nextSettings.slogan || DEFAULT_SETTINGS.slogan).trim().slice(0, 120),
        contactEmail: nextSettings.contactEmail.trim().slice(0, 120),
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
      try {
        await setDoc(doc(db, 'settings', 'storeConfig'), {
          ...sanitized,
          updatedAt: serverTimestamp(),
        });
        setSettings(sanitized);
        showToast('Store settings saved to Firestore', 'success');
      } catch (error) {
        if (isFirestoreTransientOrQuotaError(error)) {
          showToast('Database is offline or quota exceeded — try again later.', 'error');
          return;
        }
        handleFirestoreError(error, OperationType.WRITE, 'settings/storeConfig');
      }
    },
    [isAdmin, showToast]
  );

  const updateOrderStatus = useCallback(
    async (
      orderId: string,
      status: OrderStatus,
      paymentStatus?: PaymentStatus,
      rejectionReason?: string
    ) => {
      if (!isAdmin) return;
      const target = orders.find((o) => o.id === orderId);
      const rawPaymentStatus = paymentStatus ?? target?.paymentStatus ?? 'Awaiting Verification';
      const targetIsPaystack = isPaystackOrder(target) || rawPaymentStatus === 'Paid - Paystack';
      const nextPaymentStatus: PaymentStatus =
        targetIsPaystack && rawPaymentStatus !== 'Payment Rejected' ? 'Paid' : rawPaymentStatus;
      const isVerifiedPaid =
        nextPaymentStatus === 'Paid - Bank Transfer' ||
        nextPaymentStatus === 'Paid' ||
        targetIsPaystack;
      const lockedFulfillmentStatuses: OrderStatus[] = [
        'Processing',
        'Shipped',
        'Out for Delivery',
        'Ready for Pickup',
        'Picked Up',
        'Delivered',
      ];
      if (!isVerifiedPaid && lockedFulfillmentStatuses.includes(status)) {
        showToast(
          'Verify payment first before moving this order to Processing or Delivery.',
          'error'
        );
        return;
      }

      const isCancellingOrRejecting =
        status === 'Cancelled' || nextPaymentStatus === 'Payment Rejected';
      const prevStockState = target?.stockState ?? 'deducted';
      let nextStockState: 'deducted' | 'restored' = prevStockState;

      // Return stock to that exact color when order is Cancelled or Payment is Rejected (once only)
      if (isCancellingOrRejecting && target && prevStockState !== 'restored') {
        await applyOrderStockChange(target.items, 'restore');
        nextStockState = 'restored';
      } else if (!isCancellingOrRejecting && isVerifiedPaid && target && prevStockState === 'restored') {
        // Re-deduct only if order had previously been cancelled/rejected & restored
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
            status,
            paymentStatus: nextPaymentStatus,
            stockState: nextStockState,
            ...(paidAt ? { paidAt } : {}),
            ...(nextRejectionReason !== undefined
              ? { paymentRejectionReason: nextRejectionReason }
              : {}),
            updatedAt: nowIso,
          }
        : null;

      // 1. Update live React state immediately; Firestore onSnapshot keeps all devices synced
      if (updatedOrder) {
        setFirestoreOrders((prev) =>
          prev.some((o) => o.id === orderId)
            ? prev.map((o) => (o.id === orderId ? updatedOrder : o))
            : prev
        );
        setLastOrder((prev) => (prev && prev.id === orderId ? updatedOrder : prev));
      }

      const displayNumber = target?.orderNumber || orderId;
      if (paymentStatus !== undefined && status === 'Delivered' && nextPaymentStatus === 'Paid') {
        showToast(`Order ${displayNumber} verified as Paid & marked Delivered`, 'success');
      } else if (paymentStatus !== undefined) {
        showToast(
          isCancellingOrRejecting && nextStockState === 'restored' && prevStockState !== 'restored'
            ? `Order ${displayNumber} updated to ${nextPaymentStatus} · Color stock returned`
            : `Order ${displayNumber} payment updated to ${nextPaymentStatus}`,
          'success'
        );
      } else {
        showToast(
          status === 'Cancelled' && nextStockState === 'restored' && prevStockState !== 'restored'
            ? `Order ${displayNumber} cancelled · Color stock returned`
            : `Order ${displayNumber} status updated to ${status}`,
          'success'
        );
      }

      // 2. Persist to Firestore orders & orderTracking so customer tracking & other devices sync immediately
      try {
        const sanitizedPayload = target
          ? {
              orderNumber: (target.orderNumber || orderId).trim().slice(0, 40) || orderId.slice(0, 40),
              userId: sanitizeId(target.userId || 'guest') || 'guest',
              customerName: (target.customerName || 'Customer').trim().slice(0, 100) || 'Customer',
              customerEmail:
                (target.customerEmail || 'houseofomotuns@gmail.com').trim().slice(0, 120) ||
                'houseofomotuns@gmail.com',
              customerPhone: (() => {
                const p = (target.customerPhone || '').trim();
                return (p.length >= 5 ? p : '00000').slice(0, 30);
              })(),
              address: (target.address || '').slice(0, 300),
              city: (target.city || '').slice(0, 80),
              state: (target.state || 'Ogun').slice(0, 80),
              deliveryMethod: (
                [
                  'Pick up in store',
                  'Ifo / Sango Delivery',
                  'Waybill (outside Ogun State)',
                  'Door Delivery',
                  'Pickup',
                ].includes(target.deliveryMethod)
                  ? target.deliveryMethod
                  : 'Ifo / Sango Delivery'
              ) as DeliveryMethod,
              paymentMethod: (
                target.paymentMethod === 'Paystack' ? 'Paystack' : 'Bank Transfer'
              ) as PaymentMethod,
              paymentStatus: nextPaymentStatus,
              stockState: nextStockState,
              ...(paidAt ? { paidAt: paidAt.slice(0, 60) } : {}),
              status,
              items: (
                Array.isArray(target.items) && target.items.length > 0
                  ? target.items
                  : [
                      {
                        productId: 'order_item',
                        name: target.orderNumber || 'Order Item',
                        image: '',
                        price: Math.max(0, Number(target.total ?? 0) || 0),
                        size: 'Standard',
                        color: 'Default',
                        quantity: 1,
                      },
                    ]
              ).slice(0, 50),
              subtotal: Math.max(0, Number(target.subtotal ?? target.total ?? 0) || 0),
              deliveryFee: Math.max(0, Number(target.deliveryFee ?? 0) || 0),
              waybillFee: Math.max(0, Number(target.waybillFee ?? 0) || 0),
              total: Math.max(0, Number(target.total ?? 0) || 0),
              ...(target.recipientIsMe !== undefined ? { recipientIsMe: Boolean(target.recipientIsMe) } : {}),
              ...(target.recipientName ? { recipientName: target.recipientName.slice(0, 100) } : {}),
              ...(target.recipientPhone ? { recipientPhone: target.recipientPhone.slice(0, 30) } : {}),
              ...(target.orderNote ? { orderNote: target.orderNote.slice(0, 500) } : {}),
              ...(target.receiptImage && target.receiptImage.length <= 900000
                ? { receiptImage: target.receiptImage }
                : {}),
              ...(nextRejectionReason ? { paymentRejectionReason: nextRejectionReason.slice(0, 300) } : {}),
            }
          : null;

        const orderRef = doc(db, 'orders', orderId);
        const snap = await getDoc(orderRef);
        if (snap.exists()) {
          await updateDoc(orderRef, {
            status,
            paymentStatus: nextPaymentStatus,
            stockState: nextStockState,
            ...(paidAt ? { paidAt: paidAt.slice(0, 60) } : {}),
            ...(nextRejectionReason !== undefined
              ? { paymentRejectionReason: nextRejectionReason.slice(0, 300) }
              : {}),
            updatedAt: serverTimestamp(),
          });
        } else if (sanitizedPayload) {
          await setDoc(orderRef, {
            ...sanitizedPayload,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }

        if (sanitizedPayload) {
          await writeTrackingDocs(sanitizedPayload, false);
        }
      } catch (error) {
        if (!isFirestoreTransientOrQuotaError(error)) {
          console.error('Firestore order status sync error:', error);
        }
      }
    },
    [isAdmin, orders, applyOrderStockChange, writeTrackingDocs, showToast]
  );

  const verifyBankTransferOrder = useCallback(
    async (order: Order) => {
      if (!isAdmin) return;
      const nextStatus: OrderStatus = order.status === 'Ordered' ? 'Processing' : order.status;
      await updateOrderStatus(order.id, nextStatus, 'Paid - Bank Transfer', '');
      void dispatchOrderConfirmationEmail({
        ...order,
        paymentStatus: 'Paid - Bank Transfer',
        status: nextStatus,
        paidAt: order.paidAt || new Date().toISOString(),
      });
    },
    [isAdmin, updateOrderStatus]
  );

  const verifyAndConfirmOrder = useCallback(
    async (order: Order) => {
      if (!isAdmin) return;
      await updateOrderStatus(order.id, 'Delivered', 'Paid', '');
      void dispatchOrderConfirmationEmail({
        ...order,
        paymentStatus: 'Paid',
        status: 'Delivered',
        paidAt: order.paidAt || new Date().toISOString(),
      });
    },
    [isAdmin, updateOrderStatus]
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
      const snap = await getDocs(collection(db, 'users'));
      setAllCustomers(snap.docs.map((d) => d.data() as UserProfile));
    } catch (error) {
      if (isFirestoreTransientOrQuotaError(error)) {
        return;
      }
      handleFirestoreError(error, OperationType.LIST, 'users');
    }
  }, [isAdmin]);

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
    updateOrderStatus,
    fetchAllCustomers,
    seedDatabaseDefaults,
    syncFromFirestore,
    syncingFromCloud,
    migrateLocalDataToFirestore,
    migratingToCloud,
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
