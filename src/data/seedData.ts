import { Banner, Category, Order, Product, StoreSettings } from '../types';

export const DEFAULT_BANNER: Banner = {
  id: 'hero-main',
  title: 'NEW COLLECTION — Shop Smart, Live Stylish',
  subtitle: 'Curated luxury fashion, signature handbags, eyewear, timepieces, and kiddies edit delivered across Nigeria.',
  ctaText: 'Shop New Arrivals',
  image: '/src/assets/images/hero_fashion_editorial_1795724914577.jpg',
  flashSaleEndAt: new Date(Date.now() + 18 * 60 * 60 * 1000).toISOString(),
  isActive: true,
};

export const STORE_ADDRESS =
  'No. 10, Oke Street, Ahmadiyah Bus-Stop, Ojokoro LCDA, Lagos State';

export function isLegacyStoreAddress(address?: string | null): boolean {
  if (!address) return false;
  return /pastor\s*adebayo|ifeloju|olorunsogo/i.test(address);
}

export function normalizeStorePickupAddress(address?: string | null): string {
  const trimmed = String(address || '').trim();
  if (!trimmed || isLegacyStoreAddress(trimmed)) {
    return STORE_ADDRESS;
  }
  return trimmed;
}

export const DEFAULT_SETTINGS: StoreSettings = {
  storeName: 'House of Omotuns',
  slogan: 'Shop Smart... Live Stylish...',
  contactEmail: 'houseofomotuns@gmail.com',
  whatsappNumber: '+2348026664757',
  instagramHandle: '@houseofomotunss',
  tiktokHandle: '@Houseofomotuns',
  freeDeliveryThreshold: 200000,
  lagosDeliveryFee: 3000,
  interstateDeliveryFee: 5500,
  pickupAddress: STORE_ADDRESS,
  bankName: 'MONIEPOINT',
  bankAccountName: 'OMOTUNS BEAUTY WORLD',
  bankAccountNumber: '5362806791',
};

export const DEFAULT_CATEGORIES: Category[] = [
  {
    id: 'cat_home_kitchen',
    name: 'Home & Kitchen Utensils & Appliances',
    slug: 'home-kitchen-utensils-appliances',
    image: '/src/assets/images/prod_air_fryer_kitchen_1795807526587.jpg',
    description:
      'Air Fryer, Food Processor, Blender, Mixer, Toaster Machine, Breakfast Maker / Oven, Pot, Gas Cooker, Cutlery, Lunch Box, Vacuum Flask, Food Flask, Water Bottles & Towels.',
    sortOrder: 1,
    isVisible: true,
  },
  {
    id: 'cat_baby_kiddies',
    name: 'Baby & Kiddies',
    slug: 'baby-kiddies',
    image: '/src/assets/images/prod_kiddies_tablet_school_1795807527720.jpg',
    description: 'Baby Items, Kiddies Tablet, Back To School Items, Lunch Box & Water Bottles.',
    sortOrder: 2,
    isVisible: true,
  },
  {
    id: 'cat_beauty_wellness',
    name: 'Beauty & Wellness',
    slug: 'beauty-wellness',
    image: '/src/assets/images/prod_beauty_perfume_jewelry_1795807527025.jpg',
    description: 'Jewelry, Perfume, Massagers & Blood Pressure Monitors.',
    sortOrder: 3,
    isVisible: true,
  },
  {
    id: 'cat_home_comfort',
    name: 'Home Comfort & Power',
    slug: 'home-comfort-power',
    image: '/src/assets/images/prod_rechargeable_fan_power_1795807527123.jpg',
    description: 'Rechargeable Fan, Rechargeable Lamp & High-Capacity Power Banks.',
    sortOrder: 4,
    isVisible: true,
  },
  {
    id: 'cat_fashion_accessories',
    name: 'Fashion & Accessories',
    slug: 'fashion-accessories',
    image: '/src/assets/images/prod_pink_blazer_set_1795724914660.jpg',
    description: 'Clothes, Shoes, Bags, Watches, Eye Glasses & Caps.',
    sortOrder: 5,
    isVisible: true,
  },
  {
    id: 'cat_flash_deals',
    name: 'Flash Deals',
    slug: 'flash-deals',
    image: '/src/assets/images/prod_quilted_tote_bag_1795724915448.jpg',
    description: 'All discounted products across every House of Omotuns collection.',
    sortOrder: 6,
    isVisible: true,
  },
  {
    id: 'cat_new_arrivals',
    name: 'New Arrivals',
    slug: 'new-arrivals',
    image: '/src/assets/images/prod_silk_wrap_dress_1795724915458.jpg',
    description: 'Newest arrivals freshly curated for smart, stylish living.',
    sortOrder: 7,
    isVisible: true,
  },
];

export const DEMO_PRODUCT_IDS: ReadonlySet<string> = new Set([
  'prod_digital_air_fryer',
  'prod_beauty_elixir_set',
  'prod_rechargeable_fan_trio',
  'prod_kiddies_tablet_school_set',
  'prod_rose_blazer_set',
  'prod_silk_wrap_dress',
  'prod_cateye_sunglasses',
  'prod_gold_optical_frames',
  'prod_quilted_chain_bag',
  'prod_structured_ivory_tote',
  'prod_monogram_cap',
  'prod_velvet_strappy_heels',
  'prod_platform_sneakers',
  'prod_aurelia_watch',
  'prod_kiddies_linen_set',
]);

export const DEFAULT_PRODUCTS: Product[] = [];

export const DELETED_STUCK_ORDER_NUMBERS: ReadonlySet<string> = new Set([
  'HOO-2026-3580',
  'HOO-2026-6130',
]);

export const DELETED_STUCK_ORDER_IDS: ReadonlySet<string> = new Set([
  'ord_recovered_1795894083580',
  'ord_recovered_1795897064068_6130',
]);

export const DELETED_STUCK_TRACKING_KEYS: readonly string[] = [
  'ordnum_HOO-2026-3580__dahunsiolusola98_gmail_com',
  'ordnum_HOO-2026-6130__dahunsiolusola98_gmail_com',
];

export function isDeletedStuckOrder(
  order?: { id?: string; orderNumber?: string } | null
): boolean {
  if (!order) return false;
  const id = String(order.id || '').trim();
  const num = String(order.orderNumber || '').trim().toUpperCase();
  return DELETED_STUCK_ORDER_IDS.has(id) || DELETED_STUCK_ORDER_NUMBERS.has(num);
}

export const RECOVERED_ORDERS: Order[] = [];

export function matchesOrderReferenceOrId(order: Order, rawQuery: string): boolean {
  const clean = rawQuery.trim().replace(/^#/, '').toLowerCase();
  if (!clean) return false;
  if (order.orderNumber.toLowerCase() === clean) return true;
  if (order.id.toLowerCase() === clean) return true;
  return false;
}

export function makeTrackingLookupKey(
  prefix: 'ordnum',
  code: string,
  email: string
): string {
  const cleanCode = code
    .trim()
    .replace(/^#/, '')
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '_');
  const cleanEmail = email
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '_');
  return `${prefix}_${cleanCode}__${cleanEmail}`.slice(0, 124);
}

