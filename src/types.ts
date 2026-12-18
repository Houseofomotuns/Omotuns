export const CATEGORIES = [
  'Home & Kitchen Utensils & Appliances',
  'Baby & Kiddies',
  'Beauty & Wellness',
  'Home Comfort & Power',
  'Fashion & Accessories',
  'Flash Deals',
  'New Arrivals',
] as const;

export type CategoryName = (typeof CATEGORIES)[number];

export function normalizeCategoryName(raw: string | undefined | null): CategoryName {
  if (!raw) return 'Fashion & Accessories';
  const trimmed = raw.trim();
  if ((CATEGORIES as readonly string[]).includes(trimmed)) {
    return trimmed as CategoryName;
  }
  const lower = trimmed.toLowerCase();
  if (
    lower === 'clothes' ||
    lower === 'clothing' ||
    lower === 'eye glasses' ||
    lower === 'eyeglasses' ||
    lower === 'bags' ||
    lower === 'caps' ||
    lower === 'shoes' ||
    lower === 'watches' ||
    lower === 'fashion' ||
    lower === 'accessories'
  ) {
    return 'Fashion & Accessories';
  }
  if (lower === 'kiddies' || lower === 'baby' || lower === 'baby & kiddies') {
    return 'Baby & Kiddies';
  }
  if (lower.includes('kitchen') || lower.includes('utensil') || lower.includes('appliance')) {
    return 'Home & Kitchen Utensils & Appliances';
  }
  if (lower.includes('beauty') || lower.includes('wellness')) {
    return 'Beauty & Wellness';
  }
  if (lower.includes('comfort') || lower.includes('power')) {
    return 'Home Comfort & Power';
  }
  if (lower.includes('flash')) return 'Flash Deals';
  if (lower.includes('new arrival')) return 'New Arrivals';
  return 'Fashion & Accessories';
}

export function normalizeCategoryList(
  rawCategories?: unknown,
  fallbackCategory?: string | null
): CategoryName[] {
  const collected: CategoryName[] = [];
  const pushUnique = (raw: string) => {
    const trimmed = raw.trim();
    if (!trimmed) return;
    const normalized = normalizeCategoryName(trimmed);
    if (!collected.includes(normalized)) {
      collected.push(normalized);
    }
  };

  if (Array.isArray(rawCategories)) {
    for (const entry of rawCategories) {
      if (typeof entry === 'string') {
        for (const part of entry.split(',')) {
          pushUnique(part);
        }
      }
    }
  } else if (typeof rawCategories === 'string' && rawCategories.trim()) {
    for (const part of rawCategories.split(',')) {
      pushUnique(part);
    }
  }

  if (collected.length === 0 && typeof fallbackCategory === 'string' && fallbackCategory.trim()) {
    for (const part of fallbackCategory.split(',')) {
      pushUnique(part);
    }
  }

  if (collected.length === 0) {
    return ['Fashion & Accessories'];
  }
  return collected.slice(0, 3);
}

export function getProductCategories(
  product: Pick<Product, 'category' | 'categories'>
): CategoryName[] {
  return normalizeCategoryList(product.categories, product.category);
}

export function productHasCategory(
  product: Pick<Product, 'category' | 'categories'>,
  target: CategoryName
): boolean {
  return getProductCategories(product).includes(target);
}

export const NIGERIAN_STATES = [
  'Lagos',
  'Abuja (FCT)',
  'Ogun',
  'Oyo',
  'Rivers',
  'Kano',
  'Enugu',
  'Anambra',
  'Delta',
  'Edo',
  'Kaduna',
  'Kwara',
  'Ondo',
  'Osun',
  'Ekiti',
  'Akwa Ibom',
  'Cross River',
  'Abia',
  'Imo',
  'Plateau',
  'Benue',
  'Borno',
  'Sokoto',
] as const;

export const ORDER_STATUSES = [
  'Awaiting Verification',
  'Paid',
  'Processing',
  'Shipped',
  'Ready for Pickup',
  'Delivered',
] as const;

export type OrderStatus =
  | 'Awaiting Verification'
  | 'Paid'
  | 'Processing'
  | 'Shipped'
  | 'Ready for Pickup'
  | 'Delivered'
  | 'Ordered'
  | 'Out for Delivery'
  | 'Picked Up'
  | 'Cancelled';

export function normalizeOrderStatus(raw?: string | null): OrderStatus {
  const clean = String(raw || '').trim().toLowerCase();
  if (!clean || clean === 'awaiting verification' || clean === 'ordered') {
    return 'Awaiting Verification';
  }
  if (clean === 'paid') return 'Paid';
  if (clean === 'processing') return 'Processing';
  if (clean === 'shipped' || clean === 'out for delivery') return 'Shipped';
  if (clean === 'ready for pickup') return 'Ready for Pickup';
  if (clean === 'delivered' || clean === 'picked up') return 'Delivered';
  if (clean === 'cancelled') return 'Cancelled';
  return 'Awaiting Verification';
}
export type DeliveryMethod =
  | 'Pick up in store'
  | 'Ifo / Sango Delivery'
  | 'Waybill (outside Ogun State)'
  | 'Door Delivery'
  | 'Pickup';
export type PaymentMethod = 'Bank Transfer' | 'Paystack';
export type PaymentStatus =
  | 'Awaiting Verification'
  | 'Paid - Bank Transfer'
  | 'Paid - Paystack'
  | 'Payment Rejected'
  | 'Paid';

export interface ColorSizeStock {
  size: string;
  stock: number;
}

export interface ColorVariant {
  id: string;
  name: string;
  hex: string;
  swatchImage?: string;
  stock: number;
  extraPrice?: number;
  image?: string;
  sizeStocks?: ColorSizeStock[];
}

export interface Product {
  id: string;
  name: string;
  category: CategoryName;
  categories?: CategoryName[];
  price: number;
  oldPrice: number;
  stock: number;
  sizes: string[];
  colors: string[];
  colorVariants?: ColorVariant[];
  images: string[];
  videoUrl?: string;
  description: string;
  isFlashSale: boolean;
  isTrending: boolean;
  isBestSeller: boolean;
  isNewArrival: boolean;
  isVisible: boolean;
  ratingAvg: number;
  reviewCount: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Category {
  id: string;
  name: CategoryName;
  slug: string;
  image: string;
  description: string;
  sortOrder: number;
  isVisible: boolean;
}

export interface Banner {
  id: string;
  title: string;
  subtitle: string;
  ctaText: string;
  image: string;
  flashSaleEndAt?: string;
  isActive: boolean;
}

export interface PromoBanner {
  id: string;
  title: string;
  subtitle: string;
  buttonText: string;
  buttonLink: string;
  imageUrl: string;
  startsAt?: string;
  endsAt?: string;
  isActive: boolean;
  createdAt?: string;
}

export interface StoreSettings {
  storeName: string;
  slogan: string;
  contactEmail: string;
  adminEmail?: string;
  whatsappNumber: string;
  instagramHandle: string;
  tiktokHandle: string;
  freeDeliveryThreshold: number;
  lagosDeliveryFee: number;
  interstateDeliveryFee: number;
  pickupAddress: string;
  bankName: string;
  bankAccountName: string;
  bankAccountNumber: string;
}

export interface AdminNotification {
  id: string;
  title: string;
  message: string;
  type: string;
  orderId: string;
  isRead: boolean;
  createdAt: string;
}

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  phone?: string;
  defaultAddress?: string;
  defaultCity?: string;
  defaultState?: string;
  role: 'customer' | 'admin';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CartItem {
  id: string;
  productId: string;
  name: string;
  image: string;
  price: number;
  size: string;
  color: string;
  quantity: number;
}

export interface OrderItem {
  productId: string;
  name: string;
  image: string;
  price: number;
  size: string;
  color: string;
  quantity: number;
}

export interface Order {
  id: string;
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
  items: OrderItem[];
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
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type ReviewStatus = 'published' | 'hidden';

export interface Review {
  id: string;
  productId: string;
  userId: string;
  userName: string;
  rating: number;
  comment: string;
  verifiedPurchase: boolean;
  status?: ReviewStatus;
  adminReply?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AppUser {
  uid: string;
  email: string | null;
  displayName: string | null;
  emailVerified: boolean;
}

export type AppRoute =
  | 'home'
  | 'shop'
  | 'product'
  | 'cart'
  | 'checkout'
  | 'order-success'
  | 'account'
  | 'tracking'
  | 'track-order'
  | 'wishlist'
  | 'admin'
  | 'about'
  | 'contact'
  | 'privacy-policy'
  | 'terms'
  | 'shipping-and-returns'
  | 'cookie-policy'
  | 'blog';

import { BRAND_ASSETS } from './data/brandAssets';

export const ADMIN_EMAIL = 'houseofomotuns@gmail.com';
export const BRAND_LOGO_URL = '/assets/aistudio/house-of-omotuns-logo_5c1c4840.jpg';
export const HERO_LOGO_URL = BRAND_ASSETS.logoLightPink;
export const DEFAULT_PROMO_IMAGE = '/src/assets/images/promo_banner_vip_edit_1797283659505.jpg';
