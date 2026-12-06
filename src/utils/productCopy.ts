import { BRAND_ASSETS, resolveBrandAssetUrl } from '../data/brandAssets';
import { CategoryName, Product } from '../types';

const CATEGORY_DEFAULT_IMAGES: Record<CategoryName, string> = {
  'Home & Kitchen Utensils & Appliances': BRAND_ASSETS.prodAirFryerKitchen,
  'Baby & Kiddies': BRAND_ASSETS.prodKiddiesOutfit,
  'Beauty & Wellness': BRAND_ASSETS.prodBeautyPerfumeJewelry,
  'Home Comfort & Power': BRAND_ASSETS.prodRechargeableFanPower,
  'Fashion & Accessories': BRAND_ASSETS.prodPinkBlazerSet,
  'Flash Deals': BRAND_ASSETS.prodQuiltedToteBag,
  'New Arrivals': BRAND_ASSETS.prodSilkWrapDress,
};

const CATEGORY_COPY_TEMPLATES: Record<CategoryName, (name: string) => string> = {
  'Home & Kitchen Utensils & Appliances': (name) =>
    `${name} is crafted for reliable performance and effortless cleaning in modern Nigerian kitchens. Built with durable materials for daily meal preparation, it delivers dependable value and sleek countertop appeal. Available for swift Lagos delivery, nationwide waybill, or free store pickup in Ojokoro.`,
  'Baby & Kiddies': (name) =>
    `${name} is thoughtfully designed with child-friendly materials, comfort, and lasting everyday durability. Ideal for school days, weekend outings, or gifting, it gives parents peace of mind without compromising on style. Ships securely across Nigeria from our Lagos boutique.`,
  'Beauty & Wellness': (name) =>
    `${name} brings everyday elegance and self-care convenience straight to your personal routine. Carefully inspected by House of Omotuns for consistent quality and refined presentation, it makes a wonderful personal treat or thoughtful gift. Available with fast bank-transfer verification and nationwide delivery.`,
  'Home Comfort & Power': (name) =>
    `${name} keeps your home comfortable, bright, and powered up when it matters most. Engineered for practical everyday use and dependable battery/power efficiency in Nigerian households. Backed by responsive customer support and swift dispatch from Lagos.`,
  'Fashion & Accessories': (name) =>
    `${name} blends timeless House of Omotuns sophistication with comfortable, everyday wearability. Finished with clean detailing that transitions smoothly from daytime errands to special celebrations across Nigeria. Ready for doorstep delivery or free pickup at our Ojokoro showroom.`,
  'Flash Deals': (name) =>
    `${name} is featured in our limited-time VIP value selection with significant savings in Naira while stock lasts. Every piece meets House of Omotuns quality checks for finish, durability, and presentation. Order online via bank transfer for prompt confirmation and dispatch.`,
  'New Arrivals': (name) =>
    `${name} is one of our freshest arrivals curated for smart, stylish living across Nigeria. Carefully inspected for quality finish and versatile appeal, it pairs seamlessly with your everyday favorites. Available now for quick Lagos shipping and nationwide waybill delivery.`,
};

export function getReliableProductImage(product: Product): string {
  const firstImg = product.images?.find((img) => typeof img === 'string' && img.trim().length > 0);
  if (firstImg) return resolveBrandAssetUrl(firstImg);
  const variantImg = product.colorVariants?.find((v) => typeof v.image === 'string' && v.image.trim().length > 0)?.image;
  if (variantImg) return resolveBrandAssetUrl(variantImg);
  return CATEGORY_DEFAULT_IMAGES[product.category] || BRAND_ASSETS.prodPinkBlazerSet;
}

export function getFullProductDescription(product: Product): string {
  const raw = (product.description || '').trim();
  const isPlaceholder = /^(lorem|todo|tbd|coming soon|test|sample|n\/a|\.+|-+)$/i.test(raw);
  if (raw.length >= 70 && !isPlaceholder) {
    return raw;
  }
  const fallback = CATEGORY_COPY_TEMPLATES[product.category]?.(product.name)
    || `${product.name} is quality-checked and curated by House of Omotuns for smart, stylish everyday value across Nigeria. Available for convenient bank transfer checkout, Lagos doorstep dispatch, or free store pickup.`;

  if (raw && !isPlaceholder) {
    const cleanStart = raw.endsWith('.') ? raw : `${raw}.`;
    return `${cleanStart} ${fallback}`;
  }
  return fallback;
}
