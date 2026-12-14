import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import {
  DEFAULT_PROMO_IMAGE,
  Product,
  PromoBanner,
  normalizeCategoryList,
} from '../types';

const env = (import.meta as { env?: Record<string, string | undefined> }).env || {};

export const SUPABASE_URL = (
  env.VITE_SUPABASE_URL || 'https://ohlnejmtkveqvophtnsh.supabase.co'
)
  .trim()
  .replace(/\/+$/, '');

export const SUPABASE_ANON_KEY = (
  env.VITE_SUPABASE_ANON_KEY || 'sb_publishable_5M4WIK_VOiTebsM6PN4NNg_lPPSdB1O'
).trim();

const MIGRATE_KEY_STORAGE = 'hoo_migrate_supabase_key';

export function createSupabaseClientWithConfig(
  url: string = SUPABASE_URL,
  key: string = SUPABASE_ANON_KEY
): SupabaseClient {
  return createClient(url.trim().replace(/\/+$/, ''), key.trim(), {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
}

export const supabase: SupabaseClient = createSupabaseClientWithConfig(
  SUPABASE_URL,
  SUPABASE_ANON_KEY
);

/**
 * Uses an admin-supplied Supabase key from localStorage (if provided)
 * or falls back to the configured app anon key.
 */
export function getSupabaseWriteClient(): SupabaseClient {
  try {
    const customKey = localStorage.getItem(MIGRATE_KEY_STORAGE)?.trim();
    if (customKey && customKey !== SUPABASE_ANON_KEY) {
      return createSupabaseClientWithConfig(SUPABASE_URL, customKey);
    }
  } catch {
    // ignore storage errors
  }
  return supabase;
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
  const images =
    imagesArr.length > 0 ? imagesArr : primaryImage ? [primaryImage] : [];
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
    startsAt: typeof row.starts_at === 'string' && row.starts_at.trim() ? row.starts_at.trim() : undefined,
    endsAt: typeof row.ends_at === 'string' && row.ends_at.trim() ? row.ends_at.trim() : undefined,
    isActive: row.is_active !== false,
    createdAt: row.created_at || undefined,
  };
}
