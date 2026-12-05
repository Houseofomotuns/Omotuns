import { STORE_ADDRESS } from '../data/seedData';
import { CartItem, Product, StoreSettings } from '../types';
import { formatNaira } from './format';
import { getProductTotalStock } from './variants';

export interface AssistantReplyPayload {
  reply: string;
  productIds: string[];
  showCartSummary: boolean;
  showCheckoutCta: boolean;
}

const STOP_WORDS = new Set([
  'i',
  'im',
  'am',
  'me',
  'my',
  'we',
  'you',
  'your',
  'need',
  'want',
  'looking',
  'look',
  'for',
  'find',
  'show',
  'get',
  'buy',
  'have',
  'do',
  'does',
  'is',
  'are',
  'any',
  'some',
  'the',
  'a',
  'an',
  'to',
  'of',
  'in',
  'on',
  'at',
  'with',
  'under',
  'below',
  'less',
  'than',
  'within',
  'budget',
  'around',
  'max',
  'above',
  'over',
  'more',
  'please',
  'pls',
  'abeg',
  'naira',
  'ngn',
  'price',
  'cost',
  'how',
  'much',
  'can',
  'hello',
  'hi',
  'hey',
  'omotuns',
  'something',
  'anything',
  'cheap',
  'affordable',
]);

function parseAmountToken(rawNum: string, suffix?: string): number {
  const cleaned = Number(rawNum.replace(/,/g, ''));
  if (!Number.isFinite(cleaned) || cleaned <= 0) return 0;
  if (suffix && suffix.toLowerCase() === 'k') return cleaned * 1000;
  if (suffix && suffix.toLowerCase() === 'm') return cleaned * 1000000;
  return cleaned;
}

function extractPriceFilter(query: string): { maxPrice?: number; minPrice?: number } {
  const q = query.toLowerCase();
  const maxMatch = q.match(
    /(?:under|below|less than|not more than|max(?:imum)?|within|up to|<=?)\s*(?:₦|ngn|n)?\s*(\d+(?:[.,]\d+)?|\d{1,3}(?:,\d{3})+)\s*(k|m)?\b/i
  );
  if (maxMatch) {
    const val = parseAmountToken(maxMatch[1], maxMatch[2]);
    if (val > 0) return { maxPrice: val };
  }

  const minMatch = q.match(
    /(?:above|over|more than|from|min(?:imum)?|>=?)\s*(?:₦|ngn|n)?\s*(\d+(?:[.,]\d+)?|\d{1,3}(?:,\d{3})+)\s*(k|m)?\b/i
  );
  if (minMatch) {
    const val = parseAmountToken(minMatch[1], minMatch[2]);
    if (val > 0) return { minPrice: val };
  }

  // Standalone budget like "5k hair cream" or "₦10,000 bag"
  const bareKMatch = q.match(/(?:₦|ngn)?\s*(\d+(?:\.\d+)?)\s*(k)\b/i);
  if (bareKMatch) {
    const val = parseAmountToken(bareKMatch[1], bareKMatch[2]);
    if (val > 0) return { maxPrice: val };
  }

  return {};
}

function scoreProductMatch(product: Product, terms: string[]): number {
  if (terms.length === 0) return 1;
  const name = product.name.toLowerCase();
  const category = product.category.toLowerCase();
  const desc = (product.description || '').toLowerCase();
  const colors = [
    ...(product.colors || []),
    ...(product.colorVariants?.map((v) => v.name) || []),
  ]
    .join(' ')
    .toLowerCase();

  let score = 0;
  for (const term of terms) {
    const singular = term.endsWith('s') && term.length > 3 ? term.slice(0, -1) : term;
    if (name.includes(term) || (singular !== term && name.includes(singular))) score += 6;
    if (category.includes(term) || (singular !== term && category.includes(singular))) score += 4;
    if (colors.includes(term)) score += 3;
    if (desc.includes(term) || (singular !== term && desc.includes(singular))) score += 2;
  }
  return score;
}

export function buildFallbackAssistantReply(params: {
  message: string;
  products: Product[];
  cart: CartItem[];
  cartSubtotal: number;
  settings: StoreSettings;
}): AssistantReplyPayload {
  const { message, products, cart, cartSubtotal, settings } = params;
  const q = message.trim().toLowerCase();
  const visibleProducts = products.filter((p) => p.isVisible);
  const inStockProducts = visibleProducts.filter((p) => getProductTotalStock(p) > 0);
  const searchPool = inStockProducts.length > 0 ? inStockProducts : visibleProducts;
  const cartCount = cart.reduce((sum, item) => sum + item.quantity, 0);

  // 1. Cart & Checkout Intent
  const wantsCheckout =
    /\b(checkout|check out|place order|proceed to pay|finish order|complete order)\b/i.test(q);
  const wantsCart =
    /\b(cart|bag|basket|my items|how much is my|total in|view cart|view bag)\b/i.test(q);

  if (wantsCheckout || wantsCart) {
    if (cartCount === 0) {
      const sample = searchPool.slice(0, 3);
      return {
        reply:
          sample.length > 0
            ? 'Your shopping bag is empty right now, dear! Let me show you a few popular items you can add straight to your bag.'
            : 'Your shopping bag is currently empty. Tell me what you would like to shop for and I will help you find it!',
        productIds: sample.map((p) => p.id),
        showCartSummary: true,
        showCheckoutCta: false,
      };
    }

    const remainingForFree = Math.max(0, settings.freeDeliveryThreshold - cartSubtotal);
    const freeNote =
      remainingForFree === 0
        ? 'Great news — you qualify for FREE delivery!'
        : `Add ${formatNaira(remainingForFree)} more to enjoy FREE delivery.`;

    return {
      reply: wantsCheckout
        ? `You're ready to go! You have ${cartCount} item${cartCount > 1 ? 's' : ''} in your bag totalling ${formatNaira(cartSubtotal)}. Tap "Go to Checkout" below, pay via Bank Transfer, and upload your receipt.`
        : `You currently have ${cartCount} item${cartCount > 1 ? 's' : ''} in your bag, and your total is ${formatNaira(cartSubtotal)}. ${freeNote}`,
      productIds: [],
      showCartSummary: true,
      showCheckoutCta: true,
    };
  }

  // 2. Store Address / Location / Pickup Intent
  if (
    /\b(address|location|where|located|office|shop location|pickup|pick up|ojokoro|ahmadiyah|direction|directions)\b/i.test(
      q
    ) &&
    !/\b(waybill|delivery fee|how much is delivery|pay|payment|transfer)\b/i.test(q)
  ) {
    return {
      reply: `Our store is at ${STORE_ADDRESS}. Store pickup is completely FREE (₦0) from Monday to Saturday, 10am to 5pm. You can also call us on +234 808 372 3275 or WhatsApp +234 802 666 4757 anytime!`,
      productIds: [],
      showCartSummary: false,
      showCheckoutCta: false,
    };
  }

  // 3. Payment Method Intent
  if (
    /\b(pay|payment|bank|transfer|account|moniepoint|card|paystack|cash|pod|delivery payment|receipt)\b/i.test(
      q
    )
  ) {
    return {
      reply: `We accept Bank Transfer only — it's super easy! At checkout, transfer your total to ${settings.bankName} (${settings.bankAccountName} · ${settings.bankAccountNumber}), upload your payment receipt (photo or PDF), and our Admin will verify and confirm your order straight away before processing starts.`,
      productIds: [],
      showCartSummary: cartCount > 0,
      showCheckoutCta: cartCount > 0,
    };
  }

  // 4. Delivery & Shipping Intent
  if (/\b(deliver|delivery|shipping|waybill|dispatch|days|arrive|how long|fee)\b/i.test(q)) {
    return {
      reply: `We deliver across Nigeria! Lagos & Ifo/Sango delivery is ${formatNaira(
        settings.lagosDeliveryFee
      )} (1–2 business days), interstate waybill is ${formatNaira(
        settings.interstateDeliveryFee
      )} + ₦500 park fee (2–4 business days), and Store Pickup at ${STORE_ADDRESS} is FREE. Orders above ${formatNaira(
        settings.freeDeliveryThreshold
      )} get FREE delivery!`,
      productIds: [],
      showCartSummary: false,
      showCheckoutCta: false,
    };
  }

  // 5. Greeting Intent
  if (/^(hi|hello|hey|good morning|good afternoon|good evening|yo|hola)\b[!.\s]*$/i.test(q)) {
    return {
      reply:
        "Hello! Welcome to House of Omotuns. Tell me what you're looking for — like dresses, bags, kitchen items, or anything under your budget — and I'll bring them up sharp sharp!",
      productIds: searchPool.slice(0, 3).map((p) => p.id),
      showCartSummary: false,
      showCheckoutCta: false,
    };
  }

  // 6. Product Search (by keyword, category, and/or price bounds)
  const { maxPrice, minPrice } = extractPriceFilter(q);
  const rawTokens = q
    .replace(/₦/g, ' ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length >= 2 && !STOP_WORDS.has(t) && !/^\d+[km]?$/.test(t));

  let priceFiltered = searchPool.filter((p) => {
    if (maxPrice !== undefined && p.price > maxPrice) return false;
    if (minPrice !== undefined && p.price < minPrice) return false;
    return true;
  });

  if (searchPool.length === 0) {
    return {
      reply:
        'Our shelves are currently being refreshed with fresh new arrivals! Check back shortly or reach out to us on WhatsApp (+234 802 666 4757) for immediate help.',
      productIds: [],
      showCartSummary: cartCount > 0,
      showCheckoutCta: cartCount > 0,
    };
  }

  if (rawTokens.length > 0) {
    const scored = priceFiltered
      .map((p) => ({ product: p, score: scoreProductMatch(p, rawTokens) }))
      .filter((entry) => entry.score > 0)
      .sort((a, b) => b.score - a.score || a.product.price - b.product.price);

    if (scored.length > 0) {
      const top = scored.slice(0, 4).map((e) => e.product);
      const priceHint = maxPrice !== undefined ? ` under ${formatNaira(maxPrice)}` : '';
      return {
        reply: `Yes, we've got you covered! Here ${
          top.length === 1 ? 'is a lovely match' : `are ${top.length} great options`
        }${priceHint} from our store. Tap "Add to Cart" on any one you like!`,
        productIds: top.map((p) => p.id),
        showCartSummary: false,
        showCheckoutCta: false,
      };
    }

    // No exact keyword match within budget — check if product exists outside budget
    const outsideBudget = searchPool
      .map((p) => ({ product: p, score: scoreProductMatch(p, rawTokens) }))
      .filter((e) => e.score > 0)
      .sort((a, b) => a.product.price - b.product.price);

    if (outsideBudget.length > 0 && maxPrice !== undefined) {
      const closest = outsideBudget.slice(0, 3).map((e) => e.product);
      return {
        reply: `Aww, we don't currently have that exact item under ${formatNaira(
          maxPrice
        )}, but here are our closest affordable options in the store right now:`,
        productIds: closest.map((p) => p.id),
        showCartSummary: false,
        showCheckoutCta: false,
      };
    }

    // Polite unavailable message + similar/available suggestions
    const budgetMatches =
      priceFiltered.length > 0 ? priceFiltered.slice(0, 4) : searchPool.slice(0, 4);
    const label = rawTokens.join(' ');
    return {
      reply: `So sorry, we don't have "${label}" available right now. No wahala though — check out these similar and popular items we have in stock for you:`,
      productIds: budgetMatches.map((p) => p.id),
      showCartSummary: false,
      showCheckoutCta: false,
    };
  }

  // Budget-only query (e.g. "show me items under 10k")
  if (maxPrice !== undefined || minPrice !== undefined) {
    if (priceFiltered.length > 0) {
      const sorted = [...priceFiltered].sort((a, b) => a.price - b.price).slice(0, 4);
      const rangeText =
        maxPrice !== undefined
          ? `under ${formatNaira(maxPrice)}`
          : `from ${formatNaira(minPrice || 0)}`;
      return {
        reply: `Here are nice picks we have ${rangeText}! Tap "Add to Cart" to grab yours:`,
        productIds: sorted.map((p) => p.id),
        showCartSummary: false,
        showCheckoutCta: false,
      };
    }
    const cheapest = [...searchPool].sort((a, b) => a.price - b.price).slice(0, 3);
    return {
      reply: `Sorry, we don't currently have an item in that exact price range, but here are our most affordable pieces right now:`,
      productIds: cheapest.map((p) => p.id),
      showCartSummary: false,
      showCheckoutCta: false,
    };
  }

  // General browse prompt
  const featured = searchPool.slice(0, 4);
  return {
    reply:
      "I'm here to help you shop easily! Here are some top pieces in our store right now — or tell me a product name, category, or budget (like \"under 10k\").",
    productIds: featured.map((p) => p.id),
    showCartSummary: cartCount > 0,
    showCheckoutCta: cartCount > 0,
  };
}
