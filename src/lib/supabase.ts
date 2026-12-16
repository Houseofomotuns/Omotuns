import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import {
  ADMIN_EMAIL,
  AdminNotification,
  Banner,
  Category,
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
  normalizeCategoryList,
  normalizeCategoryName,
  normalizeOrderStatus,
} from '../types';
import { DEFAULT_SETTINGS, normalizeStorePickupAddress } from '../data/seedData';

const env = (import.meta as { env?: Record<string, string | undefined> }).env || {};

export const SUPABASE_URL = (
  env.VITE_SUPABASE_URL || 'https://ohlnejmtkveqvophtnsh.supabase.co'
)
  .trim()
  .replace(/\/+$/, '');

export const SUPABASE_CONFIG_ERROR_MESSAGE = 'Site config error - contact admin';

const rawAnonKey = (env.VITE_SUPABASE_ANON_KEY || '').trim();
export const IS_SUPABASE_CONFIG_VALID =
  rawAnonKey.length > 0 && !rawAnonKey.startsWith('sb_') && rawAnonKey.startsWith('eyJ');

export const SUPABASE_ANON_KEY = IS_SUPABASE_CONFIG_VALID ? rawAnonKey : '';
export const HAS_LEGACY_JWT_ANON_KEY = IS_SUPABASE_CONFIG_VALID;

if (!IS_SUPABASE_CONFIG_VALID && typeof console !== 'undefined') {
  console.error(
    `${SUPABASE_CONFIG_ERROR_MESSAGE}: VITE_SUPABASE_ANON_KEY must be a legacy JWT anon key starting with eyJ... (not empty or sb_*)`
  );
}

const SUPABASE_CUSTOM_KEY_STORAGE = 'hoo_migrate_supabase_key';

export function createSupabaseClientWithConfig(
  url: string = SUPABASE_URL,
  key: string = SUPABASE_ANON_KEY,
  persistSession = true
): SupabaseClient {
  const effectiveKey = key.trim() || 'missing-legacy-jwt-anon-key';
  return createClient(url.trim().replace(/\/+$/, ''), effectiveKey, {
    auth: {
      persistSession,
      autoRefreshToken: persistSession,
      detectSessionInUrl: persistSession,
    },
  });
}

export const supabase: SupabaseClient = createSupabaseClientWithConfig(
  SUPABASE_URL,
  SUPABASE_ANON_KEY,
  true
);

export function getSupabaseWriteClient(): SupabaseClient {
  try {
    const customKey = localStorage.getItem(SUPABASE_CUSTOM_KEY_STORAGE)?.trim();
    if (
      customKey &&
      !customKey.startsWith('sb_') &&
      customKey.startsWith('eyJ') &&
      customKey !== SUPABASE_ANON_KEY
    ) {
      return createSupabaseClientWithConfig(SUPABASE_URL, customKey, false);
    }
  } catch {
    // ignore storage errors
  }
  return supabase;
}

export function isTableMissingError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const errObj = error as { code?: string; message?: string; status?: number };
  const code = String(errObj.code || '');
  const msg = String(errObj.message || '').toLowerCase();
  return (
    code === 'PGRST205' ||
    code === '42P01' ||
    errObj.status === 404 ||
    msg.includes('does not exist') ||
    msg.includes('schema cache') ||
    msg.includes('could not find the table')
  );
}

export function isColumnMissingError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const errObj = error as { code?: string; message?: string };
  const code = String(errObj.code || '');
  const msg = String(errObj.message || '').toLowerCase();
  return (
    code === '42703' ||
    code === 'PGRST204' ||
    msg.includes('column') ||
    msg.includes('schema cache')
  );
}

export interface SupabaseProductRow {
  id: string;
  name?: string | null;
  price?: number | string | null;
  description?: string | null;
  image_url?: string | null;
  images?: unknown;
  video_url?: string | null;
  category?: string | null;
  categories?: unknown;
  stock?: number | string | null;
  is_active?: boolean | null;
  created_at?: string | null;
  updated_at?: string | null;
}

export function mapSupabaseRowToProduct(row: SupabaseProductRow): Product {
  const categories = normalizeCategoryList(row.categories, row.category);
  const category = categories[0];
  const price = Math.max(0, Number(row.price) || 0);
  const imagesArr = Array.isArray(row.images)
    ? row.images.filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
    : [];
  const primaryImage = typeof row.image_url === 'string' ? row.image_url.trim() : '';
  const images = imagesArr.length > 0 ? imagesArr : primaryImage ? [primaryImage] : [];
  const stockNum =
    row.stock === null || row.stock === undefined || row.stock === ''
      ? 0
      : Math.max(0, Math.floor(Number(row.stock) || 0));

  return {
    id: String(row.id),
    name: String(row.name || 'Untitled Product').trim() || 'Untitled Product',
    category,
    categories,
    price,
    oldPrice: price,
    stock: stockNum,
    sizes: [],
    colors: [],
    images,
    videoUrl: typeof row.video_url === 'string' ? row.video_url.trim() : '',
    description: typeof row.description === 'string' ? row.description : '',
    isFlashSale: categories.includes('Flash Deals'),
    isTrending: true,
    isBestSeller: true,
    isNewArrival: categories.includes('New Arrivals'),
    isVisible: row.is_active !== false,
    ratingAvg: 5,
    reviewCount: 0,
    createdAt: row.created_at || undefined,
    updatedAt: row.updated_at || undefined,
  };
}

export interface SupabasePromoRow {
  id: string;
  title?: string | null;
  subtitle?: string | null;
  button_text?: string | null;
  button_link?: string | null;
  image_url?: string | null;
  starts_at?: string | null;
  ends_at?: string | null;
  is_active?: boolean | null;
  created_at?: string | null;
}

export function mapSupabaseRowToPromo(row: SupabasePromoRow): PromoBanner {
  return {
    id: String(row.id),
    title: String(row.title || '').trim() || 'FREE DELIVERY on Orders Above ₦200,000',
    subtitle: String(row.subtitle || '').trim(),
    buttonText: String(row.button_text || '').trim() || 'Shop Now',
    buttonLink: String(row.button_link || '').trim() || 'All',
    imageUrl: String(row.image_url || '').trim() || DEFAULT_PROMO_IMAGE,
    startsAt:
      typeof row.starts_at === 'string' && row.starts_at.trim() ? row.starts_at.trim() : undefined,
    endsAt: typeof row.ends_at === 'string' && row.ends_at.trim() ? row.ends_at.trim() : undefined,
    isActive: row.is_active !== false,
    createdAt: row.created_at || undefined,
  };
}

export interface SupabaseOrderRow {
  id: string;
  order_number?: string | null;
  user_id?: string | null;
  customer_name?: string | null;
  customer_email?: string | null;
  customer_phone?: string | null;
  phone?: string | null;
  customer_address?: string | null;
  customer_city?: string | null;
  address?: string | null;
  city?: string | null;
  state?: string | null;
  delivery_method?: string | null;
  payment_method?: string | null;
  payment_status?: string | null;
  paid_at?: string | null;
  status?: string | null;
  items?: unknown;
  subtotal?: number | string | null;
  delivery_fee?: number | string | null;
  waybill_fee?: number | string | null;
  total?: number | string | null;
  recipient_is_me?: boolean | null;
  recipient_name?: string | null;
  recipient_phone?: string | null;
  order_note?: string | null;
  receipt_image?: string | null;
  payment_rejection_reason?: string | null;
  stock_state?: string | null;
  created_at?: string | null;
  updated_at?: string | null;
}

export function mapSupabaseRowToOrder(row: SupabaseOrderRow, cached?: Order): Order {
  const id = String(row.id);
  const rawItems = Array.isArray(row.items)
    ? (row.items as OrderItem[])
    : cached?.items || [];
  const items: OrderItem[] = rawItems.map((it, idx) => ({
    productId: String(it.productId || cached?.items?.[idx]?.productId || 'item'),
    name: String(it.name || 'Item'),
    image: String(it.image || cached?.items?.[idx]?.image || ''),
    price: Math.max(0, Number(it.price) || 0),
    size: String(it.size || 'Standard'),
    color: String(it.color || ''),
    quantity: Math.max(1, Math.floor(Number(it.quantity) || 1)),
  }));
  const total = Math.max(0, Number(row.total ?? cached?.total ?? 0) || 0);
  const subtotal = Math.max(
    0,
    Number(row.subtotal ?? cached?.subtotal ?? total) || 0
  );
  const deliveryFee = Math.max(0, Number(row.delivery_fee ?? cached?.deliveryFee ?? 0) || 0);
  const waybillFee = Math.max(0, Number(row.waybill_fee ?? cached?.waybillFee ?? 0) || 0);

  const rawCustomerName = String(row.customer_name || cached?.customerName || 'Customer').trim();
  const embeddedOrderRefMatch = rawCustomerName.match(/\((HOO-[A-Z0-9-]+)\)\s*$/i);
  const extractedOrderNumber = embeddedOrderRefMatch?.[1]?.toUpperCase() || '';
  const cleanCustomerName = embeddedOrderRefMatch
    ? rawCustomerName.replace(/\s*\(HOO-[A-Z0-9-]+\)\s*$/i, '').trim() || rawCustomerName
    : rawCustomerName;
  const resolvedStatus = normalizeOrderStatus(row.status || cached?.status);
  const statusImpliesPaid =
    resolvedStatus === 'Paid' ||
    resolvedStatus === 'Processing' ||
    resolvedStatus === 'Shipped' ||
    resolvedStatus === 'Ready for Pickup' ||
    resolvedStatus === 'Delivered';
  const resolvedPaymentStatus = (
    statusImpliesPaid
      ? row.payment_status &&
        row.payment_status !== 'Awaiting Verification'
        ? row.payment_status
        : 'Paid'
      : row.payment_status || cached?.paymentStatus || 'Awaiting Verification'
  ) as PaymentStatus;

  return {
    id,
    orderNumber: String(row.order_number || cached?.orderNumber || extractedOrderNumber || id),
    userId: String(row.user_id || cached?.userId || 'guest'),
    customerName: cleanCustomerName,
    customerEmail: String(row.customer_email || cached?.customerEmail || ''),
    customerPhone: String(row.customer_phone || row.phone || cached?.customerPhone || ''),
    address: String(row.customer_address || row.address || cached?.address || ''),
    city: String(row.customer_city || row.city || cached?.city || ''),
    state: String(row.state || cached?.state || 'Lagos'),
    deliveryMethod: ((row.delivery_method || cached?.deliveryMethod || 'Door Delivery') as DeliveryMethod),
    paymentMethod: ((row.payment_method || cached?.paymentMethod || 'Bank Transfer') as PaymentMethod),
    paymentStatus: resolvedPaymentStatus,
    paidAt: row.paid_at || cached?.paidAt,
    status: resolvedStatus,
    items,
    subtotal,
    deliveryFee,
    waybillFee,
    total,
    recipientIsMe: row.recipient_is_me ?? cached?.recipientIsMe ?? true,
    recipientName: row.recipient_name || cached?.recipientName,
    recipientPhone: row.recipient_phone || cached?.recipientPhone,
    orderNote: row.order_note || cached?.orderNote,
    receiptImage: row.receipt_image || cached?.receiptImage,
    paymentRejectionReason: row.payment_rejection_reason ?? cached?.paymentRejectionReason,
    stockState:
      row.stock_state === 'restored' || row.stock_state === 'deducted'
        ? row.stock_state
        : cached?.stockState || 'deducted',
    createdAt: row.created_at || cached?.createdAt,
    updatedAt: row.updated_at || cached?.updatedAt,
  };
}

export interface SupabaseReviewRow {
  id: string;
  product_id?: string | null;
  user_id?: string | null;
  user_name?: string | null;
  rating?: number | string | null;
  comment?: string | null;
  verified_purchase?: boolean | null;
  status?: string | null;
  admin_reply?: string | null;
  created_at?: string | null;
}

export function mapSupabaseRowToReview(row: SupabaseReviewRow): Review {
  return {
    id: String(row.id),
    productId: String(row.product_id || ''),
    userId: String(row.user_id || ''),
    userName: String(row.user_name || 'Customer'),
    rating: Math.min(5, Math.max(1, Math.round(Number(row.rating) || 5))),
    comment: String(row.comment || ''),
    verifiedPurchase: Boolean(row.verified_purchase),
    status: (row.status === 'hidden' ? 'hidden' : 'published') as ReviewStatus,
    adminReply: row.admin_reply || '',
    createdAt: row.created_at || undefined,
  };
}

export interface SupabaseSettingsRow {
  id: string;
  store_name?: string | null;
  slogan?: string | null;
  contact_email?: string | null;
  admin_email?: string | null;
  whatsapp_number?: string | null;
  instagram_handle?: string | null;
  tiktok_handle?: string | null;
  free_delivery_threshold?: number | string | null;
  lagos_delivery_fee?: number | string | null;
  interstate_delivery_fee?: number | string | null;
  pickup_address?: string | null;
  bank_name?: string | null;
  bank_account_name?: string | null;
  bank_account_number?: string | null;
}

export function mapSupabaseRowToSettings(row: SupabaseSettingsRow): StoreSettings {
  return {
    storeName: String(row.store_name || DEFAULT_SETTINGS.storeName),
    slogan: String(row.slogan || DEFAULT_SETTINGS.slogan),
    contactEmail: String(row.contact_email || DEFAULT_SETTINGS.contactEmail),
    adminEmail: String(row.admin_email || ADMIN_EMAIL),
    whatsappNumber: String(row.whatsapp_number || DEFAULT_SETTINGS.whatsappNumber),
    instagramHandle: String(row.instagram_handle || DEFAULT_SETTINGS.instagramHandle),
    tiktokHandle: String(row.tiktok_handle || DEFAULT_SETTINGS.tiktokHandle),
    freeDeliveryThreshold: Math.max(
      0,
      Number(row.free_delivery_threshold ?? DEFAULT_SETTINGS.freeDeliveryThreshold) || 0
    ),
    lagosDeliveryFee: Math.max(
      0,
      Number(row.lagos_delivery_fee ?? DEFAULT_SETTINGS.lagosDeliveryFee) || 0
    ),
    interstateDeliveryFee: Math.max(
      0,
      Number(row.interstate_delivery_fee ?? DEFAULT_SETTINGS.interstateDeliveryFee) || 0
    ),
    pickupAddress: normalizeStorePickupAddress(row.pickup_address || DEFAULT_SETTINGS.pickupAddress),
    bankName: String(row.bank_name || DEFAULT_SETTINGS.bankName),
    bankAccountName: String(row.bank_account_name || DEFAULT_SETTINGS.bankAccountName),
    bankAccountNumber: String(row.bank_account_number || DEFAULT_SETTINGS.bankAccountNumber),
  };
}

export interface SupabaseNotificationRow {
  id: string;
  title?: string | null;
  message?: string | null;
  type?: string | null;
  order_id?: string | null;
  is_read?: boolean | null;
  created_at?: string | null;
}

export function mapSupabaseRowToNotification(row: SupabaseNotificationRow): AdminNotification {
  return {
    id: String(row.id),
    title: String(row.title || 'New Order'),
    message: String(row.message || ''),
    type: String(row.type || 'new_order'),
    orderId: String(row.order_id || ''),
    isRead: Boolean(row.is_read),
    createdAt: String(row.created_at || new Date().toISOString()),
  };
}

export interface SupabaseCategoryRow {
  id: string;
  name?: string | null;
  slug?: string | null;
  image?: string | null;
  description?: string | null;
  sort_order?: number | null;
  is_visible?: boolean | null;
}

export function mapSupabaseRowToCategory(row: SupabaseCategoryRow): Category {
  return {
    id: String(row.id),
    name: normalizeCategoryName(row.name),
    slug: String(row.slug || 'category'),
    image: String(row.image || ''),
    description: String(row.description || ''),
    sortOrder: Number(row.sort_order ?? 0) || 0,
    isVisible: row.is_visible !== false,
  };
}

export interface SupabaseBannerRow {
  id: string;
  title?: string | null;
  subtitle?: string | null;
  cta_text?: string | null;
  image?: string | null;
  flash_sale_end_at?: string | null;
  is_active?: boolean | null;
}

export function mapSupabaseRowToBanner(row: SupabaseBannerRow): Banner {
  return {
    id: String(row.id),
    title: String(row.title || ''),
    subtitle: String(row.subtitle || ''),
    ctaText: String(row.cta_text || 'Shop Now'),
    image: String(row.image || ''),
    flashSaleEndAt: row.flash_sale_end_at || undefined,
    isActive: row.is_active !== false,
  };
}
