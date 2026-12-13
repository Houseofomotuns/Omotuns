const CANONICAL_ORIGIN = 'https://houseofomotuns.com';
const FALLBACK_OG_IMAGE = `${CANONICAL_ORIGIN}/assets/aistudio/house-of-omotuns-logo_5c1c4840.jpg`;
const FIRESTORE_PROJECT_ID = 'gen-lang-client-0682976398';
const FIRESTORE_DATABASE_ID = 'ai-studio-349c8e18-942e-41bc-afdc-424790e836ba';

interface ProductPreviewData {
  id: string;
  name: string;
  price: number;
  description: string;
  imageUrl: string;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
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

function normalizeOgImage(candidates: Array<string | undefined | null>): string {
  for (const raw of candidates) {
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
    if (!abs) continue;
    if (isJpgOrPngUrl(abs)) return abs;
  }
  return FALLBACK_OG_IMAGE;
}

function formatOgDescription(rawDescription: string, productName: string): string {
  const clean = rawDescription.replace(/\s+/g, ' ').trim();
  const base = clean || `Shop ${productName} at House of Omotuns with fast delivery across Nigeria.`;
  const snippet = base.length > 150 ? base.slice(0, 147).trimEnd() + '...' : base;
  return `${snippet} - Order now`;
}

const DEFAULT_SUPABASE_URL = 'https://ohlnejmtkveqvophtnsh.supabase.co';
const DEFAULT_SUPABASE_ANON_KEY = 'sb_publishable_5M4WIK_VOiTebsM6PN4NNg_lPPSdB1O';

async function fetchFromSupabase(productId: string): Promise<ProductPreviewData | null> {
  const supabaseUrl = (
    process.env.SUPABASE_URL ||
    process.env.VITE_SUPABASE_URL ||
    DEFAULT_SUPABASE_URL
  ).replace(/\/+$/, '');
  const supabaseKey =
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.SUPABASE_ANON_KEY ||
    process.env.VITE_SUPABASE_ANON_KEY ||
    DEFAULT_SUPABASE_ANON_KEY;
  if (!supabaseUrl || !supabaseKey) return null;

  try {
    const endpoint = `${supabaseUrl}/rest/v1/products?id=eq.${encodeURIComponent(
      productId
    )}&select=id,name,price,description,image_url,images&limit=1`;
    const res = await fetch(endpoint, {
      headers: {
        apikey: supabaseKey,
        Authorization: `Bearer ${supabaseKey}`,
        Accept: 'application/json',
      },
    });
    if (!res.ok) return null;
    const rows = (await res.json()) as Array<{
      id?: string;
      name?: string;
      price?: number | string;
      description?: string;
      image_url?: string;
      images?: string[];
    }>;
    const row = rows?.[0];
    if (!row?.name) return null;

    return {
      id: String(row.id || productId),
      name: String(row.name).trim(),
      price: Math.max(0, Math.round(Number(row.price) || 0)),
      description: String(row.description || '').trim(),
      imageUrl: normalizeOgImage([row.image_url, ...(Array.isArray(row.images) ? row.images : [])]),
    };
  } catch {
    return null;
  }
}

interface FirestoreFieldValue {
  stringValue?: string;
  integerValue?: string;
  doubleValue?: number;
  arrayValue?: { values?: FirestoreFieldValue[] };
}

async function fetchFromFirestore(productId: string): Promise<ProductPreviewData | null> {
  if (!/^[a-zA-Z0-9_-]{1,128}$/.test(productId)) return null;
  try {
    const endpoint = `https://firestore.googleapis.com/v1/projects/${FIRESTORE_PROJECT_ID}/databases/${FIRESTORE_DATABASE_ID}/documents/products/${encodeURIComponent(
      productId
    )}`;
    const res = await fetch(endpoint);
    if (!res.ok) return null;
    const doc = (await res.json()) as { fields?: Record<string, FirestoreFieldValue> };
    const fields = doc.fields;
    if (!fields) return null;

    const name = fields.name?.stringValue?.trim();
    if (!name) return null;

    const priceRaw =
      fields.price?.doubleValue ??
      (fields.price?.integerValue ? Number(fields.price.integerValue) : 0);
    const price = Number.isFinite(priceRaw) ? Math.max(0, Math.round(priceRaw)) : 0;
    const description = fields.description?.stringValue?.trim() || '';
    const firestoreImages = (fields.images?.arrayValue?.values || []).map((v) => v.stringValue);

    return {
      id: productId,
      name,
      price,
      description,
      imageUrl: normalizeOgImage([fields.image_url?.stringValue, ...firestoreImages]),
    };
  } catch {
    return null;
  }
}

function renderProductHtml(product: ProductPreviewData): string {
  const priceText = product.price.toLocaleString('en-NG');
  const title = `${product.name} - ₦${priceText} | House of Omotuns`;
  const ogDesc = formatOgDescription(product.description, product.name);
  const targetUrl = `${CANONICAL_ORIGIN}/?product=${encodeURIComponent(product.id)}&buy_now=true`;

  const eTitle = escapeHtml(title);
  const eName = escapeHtml(product.name);
  const eDesc = escapeHtml(ogDesc);
  const eImg = escapeHtml(product.imageUrl);
  const eUrl = escapeHtml(targetUrl);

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
    <p style="margin:0 0 8px;font-size:20px;font-weight:700;color:#9A7210;">&#8358;${escapeHtml(priceText)}</p>
    <p style="margin:0 0 20px;font-size:14px;line-height:1.5;color:#52525B;">${eDesc}</p>
    <a href="${eUrl}" style="display:inline-block;padding:14px 28px;border-radius:12px;background:#EC4899;color:#FFFFFF;font-weight:700;font-size:15px;text-decoration:none;">Buy Now</a>
  </main>
</body>
</html>`;
}

function renderFallbackHtml(): string {
  const title = 'House of Omotuns — Shop Smart, Live Stylish';
  const desc = 'Shop Smart... Live Stylish... Curated luxury fashion, home & kitchen, beauty & kiddies essentials delivered across Nigeria. - Order now';
  const eTitle = escapeHtml(title);
  const eDesc = escapeHtml(desc);
  const eImg = escapeHtml(FALLBACK_OG_IMAGE);
  const eUrl = escapeHtml(`${CANONICAL_ORIGIN}/`);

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

export async function handler(event: { queryStringParameters?: Record<string, string | undefined> }) {
  const productId = (event.queryStringParameters?.id || '').trim();
  let product: ProductPreviewData | null = null;
  if (productId) {
    product = (await fetchFromSupabase(productId)) ?? (await fetchFromFirestore(productId));
  }

  return {
    statusCode: 200,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'public, max-age=120, s-maxage=300',
    },
    body: product ? renderProductHtml(product) : renderFallbackHtml(),
  };
}
