import { ColorSizeStock, ColorVariant, OrderItem, Product } from '../types';

const COLOR_HEX_MAP: Record<string, string> = {
  red: '#DC2626',
  crimson: '#B91C1C',
  maroon: '#7F1D1D',
  wine: '#881337',
  burgundy: '#881337',
  blue: '#2563EB',
  'sky blue': '#38BDF8',
  navy: '#1E3A8A',
  'royal blue': '#1D4ED8',
  black: '#111827',
  white: '#FFFFFF',
  ivory: '#FFFFF0',
  cream: '#FFFDD0',
  pink: '#EC4899',
  'blush pink': '#F9A8D4',
  'hot pink': '#DB2777',
  rose: '#F43F5E',
  'rose gold': '#B76E79',
  gold: '#D4AF37',
  champagne: '#F7E7CE',
  green: '#16A34A',
  emerald: '#059669',
  olive: '#4D7C0F',
  mint: '#6EE7B7',
  yellow: '#EAB308',
  orange: '#EA580C',
  peach: '#FDBA74',
  purple: '#9333EA',
  lilac: '#C084FC',
  lavender: '#A78BFA',
  brown: '#78350F',
  beige: '#E5C9A8',
  nude: '#D6B49A',
  silver: '#9CA3AF',
  grey: '#6B7280',
  gray: '#6B7280',
  tortoise: '#7C4700',
};

export function guessColorHex(name: string, fallback = '#EC4899'): string {
  const clean = name.trim().toLowerCase();
  if (!clean) return fallback;
  if (COLOR_HEX_MAP[clean]) return COLOR_HEX_MAP[clean];
  for (const [key, hex] of Object.entries(COLOR_HEX_MAP)) {
    if (clean.includes(key)) return hex;
  }
  return fallback;
}

export function getVariantTotalStock(variant: ColorVariant): number {
  if (variant.sizeStocks && variant.sizeStocks.length > 0) {
    return variant.sizeStocks.reduce((sum, s) => sum + Math.max(0, Number(s.stock) || 0), 0);
  }
  return Math.max(0, Number(variant.stock) || 0);
}

export function normalizeColorVariants(variants?: ColorVariant[]): ColorVariant[] {
  if (!variants || variants.length === 0) return [];
  return variants
    .map((v, idx) => {
      const cleanName = (v.name || '').trim();
      const sizeStocks: ColorSizeStock[] | undefined =
        v.sizeStocks && v.sizeStocks.length > 0
          ? v.sizeStocks
              .map((s) => ({
                size: (s.size || '').trim(),
                stock: Math.max(0, Math.floor(Number(s.stock) || 0)),
              }))
              .filter((s) => s.size.length > 0)
          : undefined;
      const computedStock =
        sizeStocks && sizeStocks.length > 0
          ? sizeStocks.reduce((sum, s) => sum + s.stock, 0)
          : Math.max(0, Math.floor(Number(v.stock) || 0));
      return {
        id: v.id || `clr_${idx}_${cleanName.toLowerCase().replace(/[^a-z0-9]/g, '') || 'v'}`,
        name: cleanName,
        hex: v.hex || guessColorHex(cleanName),
        ...(v.swatchImage ? { swatchImage: v.swatchImage } : {}),
        stock: computedStock,
        ...(v.extraPrice && Number(v.extraPrice) > 0 ? { extraPrice: Number(v.extraPrice) } : {}),
        ...(v.image ? { image: v.image } : {}),
        ...(sizeStocks && sizeStocks.length > 0 ? { sizeStocks } : {}),
      };
    })
    .filter((v) => v.name.length > 0);
}

export function hasColorVariants(product: Product): boolean {
  return Boolean(product.colorVariants && product.colorVariants.length > 0);
}

export function getColorVariants(product: Product): ColorVariant[] {
  return product.colorVariants && product.colorVariants.length > 0 ? product.colorVariants : [];
}

export function findColorVariant(product: Product, colorName?: string): ColorVariant | undefined {
  if (!colorName || !product.colorVariants || product.colorVariants.length === 0) return undefined;
  const target = colorName.trim().toLowerCase();
  return product.colorVariants.find((v) => v.name.trim().toLowerCase() === target);
}

export function getProductTotalStock(product: Product): number {
  if (hasColorVariants(product)) {
    return product.colorVariants!.reduce((sum, v) => sum + getVariantTotalStock(v), 0);
  }
  return Math.max(0, Number(product.stock) || 0);
}

export function getVariantAvailableStock(
  product: Product,
  colorName?: string,
  sizeName?: string
): number {
  if (!hasColorVariants(product)) {
    return Math.max(0, Number(product.stock) || 0);
  }
  if (!colorName) {
    return getProductTotalStock(product);
  }
  const variant = findColorVariant(product, colorName);
  if (!variant) return 0;
  if (sizeName && variant.sizeStocks && variant.sizeStocks.length > 0) {
    const sizeTarget = sizeName.trim().toLowerCase();
    const matchedSize = variant.sizeStocks.find((s) => s.size.trim().toLowerCase() === sizeTarget);
    if (matchedSize) {
      return Math.max(0, Number(matchedSize.stock) || 0);
    }
  }
  return getVariantTotalStock(variant);
}

export function getVariantEffectivePrice(product: Product, colorName?: string): number {
  if (!colorName || !hasColorVariants(product)) return product.price;
  const variant = findColorVariant(product, colorName);
  if (variant && variant.extraPrice && Number(variant.extraPrice) > 0) {
    return Number(variant.extraPrice);
  }
  return product.price;
}

export function getVariantDisplayImage(product: Product, colorName?: string): string {
  if (colorName && hasColorVariants(product)) {
    const variant = findColorVariant(product, colorName);
    if (variant?.image) return variant.image;
    if (variant?.swatchImage) return variant.swatchImage;
  }
  return product.images[0] || '';
}

export function formatColorStockSummary(product: Product): string {
  const variants = getColorVariants(product);
  if (variants.length === 0) return `Stock: ${getProductTotalStock(product)}`;
  return variants
    .map((v) => {
      const qty = getVariantTotalStock(v);
      return qty <= 0 ? `${v.name}: 0 - OUT` : `${v.name}: ${qty}`;
    })
    .join(' | ');
}

export function hasAnyLowOrOutColor(product: Product): boolean {
  const variants = getColorVariants(product);
  if (variants.length === 0) return getProductTotalStock(product) <= 5;
  return variants.some((v) => getVariantTotalStock(v) <= 2);
}

export function adjustProductStockForOrderItems(
  product: Product,
  orderItems: Pick<OrderItem, 'productId' | 'color' | 'size' | 'quantity'>[],
  direction: 'deduct' | 'restore'
): Product {
  const matchingItems = orderItems.filter((item) => item.productId === product.id);
  if (matchingItems.length === 0) return product;

  const deltaSign = direction === 'deduct' ? -1 : 1;

  if (hasColorVariants(product)) {
    const nextVariants: ColorVariant[] = product.colorVariants!.map((v) => ({
      ...v,
      ...(v.sizeStocks ? { sizeStocks: v.sizeStocks.map((s) => ({ ...s })) } : {}),
    }));

    matchingItems.forEach((item) => {
      const targetColor = (item.color || '').trim().toLowerCase();
      let variant = nextVariants.find((v) => v.name.trim().toLowerCase() === targetColor);
      if (!variant && nextVariants.length === 1) {
        variant = nextVariants[0];
      }
      if (!variant) return;

      if (variant.sizeStocks && variant.sizeStocks.length > 0) {
        const targetSize = (item.size || '').trim().toLowerCase();
        const sizeEntry =
          variant.sizeStocks.find((s) => s.size.trim().toLowerCase() === targetSize) ||
          variant.sizeStocks[0];
        if (sizeEntry) {
          sizeEntry.stock = Math.max(0, sizeEntry.stock + deltaSign * item.quantity);
        }
        variant.stock = variant.sizeStocks.reduce((sum, s) => sum + s.stock, 0);
      } else {
        variant.stock = Math.max(0, getVariantTotalStock(variant) + deltaSign * item.quantity);
      }
    });

    const nextTotalStock = nextVariants.reduce((sum, v) => sum + getVariantTotalStock(v), 0);
    return {
      ...product,
      colorVariants: nextVariants,
      colors: nextVariants.map((v) => v.name),
      stock: nextTotalStock,
    };
  }

  const totalQty = matchingItems.reduce((sum, item) => sum + Math.max(0, item.quantity), 0);
  return {
    ...product,
    stock: Math.max(0, (Number(product.stock) || 0) + deltaSign * totalQty),
  };
}
