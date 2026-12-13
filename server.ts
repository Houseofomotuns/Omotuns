import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const STORE_ADDRESS = 'No. 10, Oke Street, Ahmadiyah Bus-Stop, Ojokoro LCDA, Lagos State';
const CANONICAL_ORIGIN = 'https://houseofomotuns.com';
const FALLBACK_OG_IMAGE = `${CANONICAL_ORIGIN}/assets/aistudio/house-of-omotuns-logo_5c1c4840.jpg`;

interface FirebaseAppletConfig {
  projectId: string;
  firestoreDatabaseId: string;
}

const firebaseConfig: FirebaseAppletConfig = JSON.parse(
  fs.readFileSync(path.resolve(__dirname, 'firebase-applet-config.json'), 'utf8')
);

function escapeHtmlAttr(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function isWebpUrl(url: string): boolean {
  const pathPart = url.split('?')[0].toLowerCase();
  return pathPart.endsWith('.webp') || /[?&]format=webp\b/i.test(url);
}

function isJpgOrPngUrl(url: string): boolean {
  const pathPart = url.split('?')[0].toLowerCase();
  return pathPart.endsWith('.jpg') || pathPart.endsWith('.jpeg') || pathPart.endsWith('.png');
}

function toAbsoluteImageUrl(candidates: Array<string | undefined | null> | string | undefined): string {
  const list = Array.isArray(candidates) ? candidates : [candidates];
  for (const raw of list) {
    const clean = (raw || '').trim();
    if (!clean || clean.startsWith('data:') || isWebpUrl(clean)) continue;
    let abs = '';
    if (/^https:\/\//i.test(clean)) {
      abs = clean;
    } else if (/^http:\/\//i.test(clean)) {
      abs = `https://${clean.slice('http://'.length)}`;
    } else if (clean.startsWith('/')) {
      abs = `${CANONICAL_ORIGIN}${clean}`;
    }
    if (abs && isJpgOrPngUrl(abs)) {
      return abs;
    }
  }
  return FALLBACK_OG_IMAGE;
}

function formatOgDescription(rawDescription: string, productName: string): string {
  const clean = rawDescription.replace(/\s+/g, ' ').trim();
  const base = clean || `Shop ${productName} at House of Omotuns with fast delivery across Nigeria.`;
  const snippet = base.length > 150 ? base.slice(0, 147).trimEnd() + '...' : base;
  return `${snippet} - Order now`;
}

interface FirestoreFieldValue {
  stringValue?: string;
  integerValue?: string;
  doubleValue?: number;
  arrayValue?: { values?: FirestoreFieldValue[] };
}

const DEFAULT_SUPABASE_URL = 'https://ohlnejmtkveqvophtnsh.supabase.co';
const DEFAULT_SUPABASE_ANON_KEY = 'sb_publishable_5M4WIK_VOiTebsM6PN4NNg_lPPSdB1O';

async function fetchProductOgMetadata(productId: string): Promise<{
  id: string;
  name: string;
  price: number;
  title: string;
  description: string;
  image: string;
  url: string;
} | null> {
  if (!/^[a-zA-Z0-9_-]{1,128}$/.test(productId)) return null;

  const supabaseUrl = (
    process.env.SUPABASE_URL ||
    process.env.VITE_SUPABASE_URL ||
    DEFAULT_SUPABASE_URL
  )
    .trim()
    .replace(/\/+$/, '');
  const supabaseKey = (
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.SUPABASE_ANON_KEY ||
    process.env.VITE_SUPABASE_ANON_KEY ||
    DEFAULT_SUPABASE_ANON_KEY
  ).trim();

  if (supabaseUrl && supabaseKey) {
    const sbController = new AbortController();
    const sbTimeout = setTimeout(() => sbController.abort(), 1400);
    try {
      const sbEndpoint = `${supabaseUrl}/rest/v1/products?id=eq.${encodeURIComponent(
        productId
      )}&select=id,name,price,description,image_url,images&limit=1`;
      const sbRes = await fetch(sbEndpoint, {
        signal: sbController.signal,
        headers: {
          apikey: supabaseKey,
          Authorization: `Bearer ${supabaseKey}`,
          Accept: 'application/json',
        },
      });
      if (sbRes.ok) {
        const rows = (await sbRes.json()) as Array<{
          id?: string;
          name?: string;
          price?: number | string;
          description?: string;
          image_url?: string;
          images?: string[];
        }>;
        const row = rows?.[0];
        if (row?.name) {
          const price = Math.max(0, Math.round(Number(row.price) || 0));
          const allImages = [row.image_url, ...(Array.isArray(row.images) ? row.images : [])];
          return {
            id: String(row.id || productId),
            name: String(row.name).trim(),
            price,
            title: `${String(row.name).trim()} - ₦${price.toLocaleString('en-NG')} | House of Omotuns`,
            description: formatOgDescription(String(row.description || ''), String(row.name).trim()),
            image: toAbsoluteImageUrl(allImages),
            url: `${CANONICAL_ORIGIN}/?product=${encodeURIComponent(productId)}&buy_now=true`,
          };
        }
      }
    } catch {
      // Fall back cleanly to Firestore lookup below
    } finally {
      clearTimeout(sbTimeout);
    }
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 1600);
  try {
    const endpoint = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
      firebaseConfig.projectId
    )}/databases/${encodeURIComponent(
      firebaseConfig.firestoreDatabaseId
    )}/documents/products/${encodeURIComponent(productId)}`;
    const res = await fetch(endpoint, { signal: controller.signal });
    if (!res.ok) return null;
    const json = (await res.json()) as { fields?: Record<string, FirestoreFieldValue> };
    const fields = json.fields;
    if (!fields) return null;

    const name = fields.name?.stringValue?.trim();
    if (!name) return null;
    const priceRaw =
      fields.price?.doubleValue ??
      (fields.price?.integerValue ? Number(fields.price.integerValue) : 0);
    const price = Number.isFinite(priceRaw) ? Math.max(0, Math.round(priceRaw)) : 0;
    const rawDesc = fields.description?.stringValue?.trim() || '';
    const description = formatOgDescription(rawDesc, name);
    const allImages = [
      fields.image_url?.stringValue,
      ...(fields.images?.arrayValue?.values || []).map((v) => v.stringValue),
    ];

    return {
      id: productId,
      name,
      price,
      title: `${name} - ₦${price.toLocaleString('en-NG')} | House of Omotuns`,
      description,
      image: toAbsoluteImageUrl(allImages),
      url: `${CANONICAL_ORIGIN}/?product=${encodeURIComponent(productId)}&buy_now=true`,
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

function renderSharePreviewHtml(
  meta: {
    id: string;
    name: string;
    price: number;
    title: string;
    description: string;
    image: string;
    url: string;
  } | null
): string {
  if (!meta) {
    const eTitle = escapeHtmlAttr('House of Omotuns — Shop Smart, Live Stylish');
    const eDesc = escapeHtmlAttr(
      'Shop Smart... Live Stylish... Curated luxury fashion, home & kitchen, beauty & kiddies essentials delivered across Nigeria. - Order now'
    );
    const eImg = escapeHtmlAttr(FALLBACK_OG_IMAGE);
    const eUrl = escapeHtmlAttr(`${CANONICAL_ORIGIN}/`);
    return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${eTitle}</title>
  <meta name="description" content="${eDesc}" />
  <meta property="og:type" content="website" />
  <meta property="og:site_name" content="House of Omotuns" />
  <meta property="og:title" content="${eTitle}" />
  <meta property="og:description" content="${eDesc}" />
  <meta property="og:image" content="${eImg}" />
  <meta property="og:image:width" content="1200" />
  <meta property="og:image:height" content="630" />
  <meta property="og:url" content="${eUrl}" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content="${eTitle}" />
  <meta name="twitter:description" content="${eDesc}" />
  <meta name="twitter:image" content="${eImg}" />
  <meta http-equiv="refresh" content="0; url=${eUrl}" />
</head>
<body style="margin:0;background:#FFF1F2;color:#0A0A0A;font-family:system-ui,-apple-system,sans-serif;">
  <main style="max-width:520px;margin:40px auto;padding:24px;background:#FFFFFF;border:1px solid #FBCFE8;border-radius:20px;text-align:center;">
    <img src="${eImg}" alt="House of Omotuns" style="width:140px;height:140px;object-fit:cover;border-radius:999px;" />
    <h1 style="margin:18px 0 8px;font-size:22px;">House of Omotuns</h1>
    <p style="margin:0 0 20px;font-size:14px;color:#52525B;">${eDesc}</p>
    <a href="${eUrl}" style="display:inline-block;padding:14px 28px;border-radius:12px;background:#EC4899;color:#FFFFFF;font-weight:700;font-size:15px;text-decoration:none;">Buy Now</a>
  </main>
</body>
</html>`;
  }

  const priceText = meta.price.toLocaleString('en-NG');
  const eTitle = escapeHtmlAttr(meta.title);
  const eName = escapeHtmlAttr(meta.name);
  const eDesc = escapeHtmlAttr(meta.description);
  const eImg = escapeHtmlAttr(meta.image);
  const eUrl = escapeHtmlAttr(meta.url);

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${eTitle}</title>
  <meta name="description" content="${eDesc}" />
  <meta property="og:type" content="product" />
  <meta property="og:site_name" content="House of Omotuns" />
  <meta property="og:title" content="${eTitle}" />
  <meta property="og:description" content="${eDesc}" />
  <meta property="og:image" content="${eImg}" />
  <meta property="og:image:width" content="1200" />
  <meta property="og:image:height" content="630" />
  <meta property="og:url" content="${eUrl}" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content="${eTitle}" />
  <meta name="twitter:description" content="${eDesc}" />
  <meta name="twitter:image" content="${eImg}" />
  <meta http-equiv="refresh" content="0; url=${eUrl}" />
</head>
<body style="margin:0;background:#FFF1F2;color:#0A0A0A;font-family:system-ui,-apple-system,sans-serif;">
  <main style="max-width:520px;margin:40px auto;padding:24px;background:#FFFFFF;border:1px solid #FBCFE8;border-radius:20px;text-align:center;">
    <img src="${eImg}" alt="${eName}" style="width:100%;max-height:360px;object-fit:cover;border-radius:14px;" />
    <h1 style="margin:18px 0 8px;font-size:22px;line-height:1.3;">${eName}</h1>
    <p style="margin:0 0 8px;font-size:20px;font-weight:700;color:#9A7210;">&#8358;${escapeHtmlAttr(priceText)}</p>
    <p style="margin:0 0 20px;font-size:14px;line-height:1.5;color:#52525B;">${eDesc}</p>
    <a href="${eUrl}" style="display:inline-block;padding:14px 28px;border-radius:12px;background:#EC4899;color:#FFFFFF;font-weight:700;font-size:15px;text-decoration:none;">Buy Now</a>
  </main>
</body>
</html>`;
}

function injectOgTagsIntoHtml(
  html: string,
  meta: { title: string; description: string; image: string; url: string }
): string {
  const t = escapeHtmlAttr(meta.title);
  const d = escapeHtmlAttr(meta.description);
  const img = escapeHtmlAttr(meta.image);
  const u = escapeHtmlAttr(meta.url);

  let out = html
    .replace(/<title>[\s\S]*?<\/title>/i, `<title>${t}</title>`)
    .replace(
      /<meta\s+name="description"\s+content="[^"]*"\s*\/?>/i,
      `<meta name="description" content="${d}" />`
    )
    .replace(
      /<meta\s+property="og:title"\s+content="[^"]*"\s*\/?>/i,
      `<meta property="og:title" content="${t}" />`
    )
    .replace(
      /<meta\s+property="og:description"\s+content="[^"]*"\s*\/?>/i,
      `<meta property="og:description" content="${d}" />`
    )
    .replace(
      /<meta\s+property="og:image"\s+content="[^"]*"\s*\/?>/i,
      `<meta property="og:image" content="${img}" />`
    )
    .replace(
      /<meta\s+property="og:url"\s+content="[^"]*"\s*\/?>/i,
      `<meta property="og:url" content="${u}" />`
    )
    .replace(
      /<meta\s+name="twitter:title"\s+content="[^"]*"\s*\/?>/i,
      `<meta name="twitter:title" content="${t}" />`
    )
    .replace(
      /<meta\s+name="twitter:description"\s+content="[^"]*"\s*\/?>/i,
      `<meta name="twitter:description" content="${d}" />`
    )
    .replace(
      /<meta\s+name="twitter:image"\s+content="[^"]*"\s*\/?>/i,
      `<meta name="twitter:image" content="${img}" />`
    );

  return out;
}

const ai = process.env.GEMINI_API_KEY
  ? new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    })
  : null;

interface CatalogSummaryItem {
  id: string;
  name: string;
  category: string;
  price: number;
  oldPrice?: number;
  stock: number;
  colors: string[];
  description?: string;
}

interface ChatHistoryEntry {
  role: 'user' | 'assistant';
  text: string;
}

interface CartSummaryPayload {
  itemCount: number;
  subtotal: number;
  items: Array<{
    name: string;
    color: string;
    size: string;
    quantity: number;
    price: number;
  }>;
}

interface SettingsSummaryPayload {
  storeName?: string;
  pickupAddress?: string;
  lagosDeliveryFee?: number;
  interstateDeliveryFee?: number;
  freeDeliveryThreshold?: number;
  bankName?: string;
  bankAccountName?: string;
  bankAccountNumber?: string;
  whatsappNumber?: string;
  contactEmail?: string;
}

function extractResponseText(response: { text?: string }): string {
  return (response.text || '').trim();
}

async function startServer() {
  const app = express();
  const httpServer = http.createServer(app);
  app.use(express.json({ limit: '2mb' }));

  app.post('/api/assistant/chat', async (req: Request, res: Response) => {
    try {
      const body = req.body as {
        message?: unknown;
        history?: unknown;
        catalog?: unknown;
        cartSummary?: unknown;
        settings?: unknown;
      };

      const message = typeof body?.message === 'string' ? body.message.trim().slice(0, 600) : '';
      if (!message) {
        res.status(400).json({ error: 'Message is required.' });
        return;
      }

      if (!ai) {
        res.status(503).json({ error: 'Gemini assistant is not configured on this server.' });
        return;
      }

      const rawCatalog = Array.isArray(body?.catalog) ? (body.catalog as CatalogSummaryItem[]) : [];
      const compactCatalog = rawCatalog.slice(0, 80).map((item) => ({
        id: String(item.id || ''),
        name: String(item.name || '').slice(0, 100),
        category: String(item.category || '').slice(0, 60),
        price: Number(item.price) || 0,
        stock: Number(item.stock) || 0,
        colors: Array.isArray(item.colors) ? item.colors.slice(0, 10).map(String) : [],
        description: String(item.description || '').slice(0, 140),
      }));

      const rawHistory = Array.isArray(body?.history) ? (body.history as ChatHistoryEntry[]) : [];
      const recentHistory = rawHistory.slice(-8).map((h) => ({
        role: h.role === 'assistant' ? 'assistant' : 'user',
        text: String(h.text || '').slice(0, 350),
      }));

      const cartSummary = (body?.cartSummary || {
        itemCount: 0,
        subtotal: 0,
        items: [],
      }) as CartSummaryPayload;

      const settings = (body?.settings || {}) as SettingsSummaryPayload;
      const lagosFee = Number(settings.lagosDeliveryFee ?? 3000);
      const interstateFee = Number(settings.interstateDeliveryFee ?? 5500);
      const freeThreshold = Number(settings.freeDeliveryThreshold ?? 200000);

      const systemInstruction = [
        `You are Omotuns, the warm, helpful, Nigerian-friendly Shopping Assistant for House of Omotuns.`,
        `Speak in friendly, simple English with a polite Nigerian warmth (e.g., "No wahala!", "We've got you covered!"). Keep replies short, clear, and helpful (2–4 sentences max unless explaining a list).`,
        `IMPORTANT STORE FACTS (always use these exact facts):`,
        `- Store Address / Pickup Location: ${STORE_ADDRESS}. Store pickup is FREE (₦0), Mon–Sat 10am–5pm.`,
        `- Delivery: Lagos / Ifo / Sango delivery is ₦${lagosFee.toLocaleString('en-NG')} (1–2 business days). Interstate Waybill is ₦${interstateFee.toLocaleString('en-NG')} + ₦500 park fee (2–4 business days). Delivery is FREE on orders above ₦${freeThreshold.toLocaleString('en-NG')}.`,
        `- Payment: Bank Transfer ONLY (${settings.bankName || 'MONIEPOINT'} | ${settings.bankAccountName || 'OMOTUNS BEAUTY WORLD'} | ${settings.bankAccountNumber || '5362806791'}). Customer transfers, uploads proof of payment (receipt image or PDF) at checkout, then Admin verifies payment and confirms before processing begins.`,
        `- Contact: Call +234 808 372 3275, WhatsApp ${settings.whatsappNumber || '+234 802 666 4757'}, Email ${settings.contactEmail || 'houseofomotuns@gmail.com'}.`,
        `RULES FOR PRODUCT RECOMMENDATIONS:`,
        `- Only return product IDs in "productIds" that EXACTLY exist in the provided catalog array below. Never invent products or prices.`,
        `- Respect budget constraints accurately (e.g., "under 10k" means price <= 10000).`,
        `- If the customer asks for a product that is NOT in the catalog, politely explain we don't have that exact item right now and suggest up to 4 closest or popular available items from the catalog (or leave productIds empty if the catalog itself is empty).`,
        `- Set "showCartSummary" to true if the customer asks about their bag/cart, total price, or checkout.`,
        `- Set "showCheckoutCta" to true if the customer wants to checkout, pay, or finish their order.`,
      ].join('\n');

      const promptPayload = JSON.stringify({
        customerMessage: message,
        recentConversation: recentHistory,
        customerCart: cartSummary,
        storeCatalog: compactCatalog,
      });

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: promptPayload,
        config: {
          systemInstruction,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              reply: {
                type: Type.STRING,
                description: 'Friendly Nigerian-English response to the customer.',
              },
              productIds: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: 'Up to 4 matching product IDs from storeCatalog.',
              },
              showCartSummary: {
                type: Type.BOOLEAN,
                description: 'True when showing the customer their current bag count & total.',
              },
              showCheckoutCta: {
                type: Type.BOOLEAN,
                description: 'True when showing a Go to Checkout button.',
              },
            },
            required: ['reply', 'productIds', 'showCartSummary', 'showCheckoutCta'],
          },
        },
      });

      const rawText = extractResponseText(response);
      if (!rawText) {
        res.status(502).json({ error: 'Empty response from assistant.' });
        return;
      }

      const parsed = JSON.parse(rawText) as {
        reply?: string;
        productIds?: string[];
        showCartSummary?: boolean;
        showCheckoutCta?: boolean;
      };

      const validCatalogIds = new Set(compactCatalog.map((c) => c.id));
      const safeProductIds = Array.isArray(parsed.productIds)
        ? parsed.productIds.filter((id) => validCatalogIds.has(id)).slice(0, 4)
        : [];

      res.json({
        reply: String(parsed.reply || "I'm here to help you shop at House of Omotuns!"),
        productIds: safeProductIds,
        showCartSummary: Boolean(parsed.showCartSummary),
        showCheckoutCta: Boolean(parsed.showCheckoutCta),
      });
    } catch (err) {
      console.error('Omotuns assistant API error:', err);
      res.status(500).json({ error: 'Unable to reach assistant right now.' });
    }
  });

  app.get('/ads.txt', (_req: Request, res: Response) => {
    res.type('text/plain; charset=utf-8');
    res.send('google.com, pub-2215050688687450, DIRECT, f08c47fec0942fa0');
  });

  app.get('/share-preview', async (req: Request, res: Response) => {
    const productId = typeof req.query.id === 'string' ? req.query.id.trim() : '';
    const meta = productId ? await fetchProductOgMetadata(productId) : null;
    res
      .status(200)
      .set({
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'public, max-age=120, s-maxage=300',
      })
      .send(renderSharePreviewHtml(meta));
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        ws: { server: httpServer },
      },
      appType: 'spa',
    });

    app.get('/', async (req: Request, res: Response, next) => {
      const productId = typeof req.query.product === 'string' ? req.query.product.trim() : '';
      if (!productId) {
        next();
        return;
      }
      try {
        const meta = await fetchProductOgMetadata(productId);
        if (!meta) {
          next();
          return;
        }
        const rawHtml = fs.readFileSync(path.resolve(__dirname, 'index.html'), 'utf8');
        const injected = injectOgTagsIntoHtml(rawHtml, meta);
        const transformed = await vite.transformIndexHtml(req.originalUrl, injected);
        res.status(200).set({ 'Content-Type': 'text/html' }).end(transformed);
      } catch {
        next();
      }
    });

    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distPath)) {
      app.get('/', async (req: Request, res: Response) => {
        const indexPath = path.join(distPath, 'index.html');
        const productId = typeof req.query.product === 'string' ? req.query.product.trim() : '';
        if (productId) {
          const meta = await fetchProductOgMetadata(productId);
          if (meta) {
            const rawHtml = fs.readFileSync(indexPath, 'utf8');
            res.status(200).set({ 'Content-Type': 'text/html' }).send(injectOgTagsIntoHtml(rawHtml, meta));
            return;
          }
        }
        res.sendFile(indexPath);
      });
      app.use(express.static(distPath));
      app.get('*', (_req: Request, res: Response) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`House of Omotuns server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
