// Supabase Edge Function: send-order-email
// Sends Resend order confirmation emails (exact table + full summary format) to both Admin and Customer.

declare const Deno: {
  env: { get(key: string): string | undefined };
  serve: (handler: (req: Request) => Response | Promise<Response>) => void;
};

const DEFAULT_ADMIN_EMAIL = 'houseofomotuns@gmail.com';
const DEFAULT_FROM_EMAIL = 'House of Omotuns <onboarding@resend.dev>';
const FALLBACK_FROM_EMAIL = 'House of Omotuns <onboarding@resend.dev>';
const DEFAULT_BANK_NAME = 'Moniepoint';
const DEFAULT_BANK_ACCOUNT = '5362806791';

const corsHeaders: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

interface OrderEmailRequest {
  order_id?: string;
  orderId?: string;
  orderNumber?: string;
  customerName?: string;
  customerEmail?: string;
  customerPhone?: string;
  total?: number | string;
  subtotal?: number | string;
  deliveryFee?: number | string;
  itemsSummary?: string;
  address?: string;
  adminEmail?: string;
  receiptFilename?: string;
}

interface DbOrderItem {
  name?: string;
  price?: number | string;
  quantity?: number | string;
  color?: string;
  size?: string;
}

interface DbOrderRow {
  id: string;
  order_number?: string | null;
  customer_name?: string | null;
  customer_email?: string | null;
  customer_phone?: string | null;
  phone?: string | null;
  customer_address?: string | null;
  customer_city?: string | null;
  address?: string | null;
  city?: string | null;
  state?: string | null;
  items?: DbOrderItem[] | null;
  subtotal?: number | string | null;
  delivery_fee?: number | string | null;
  waybill_fee?: number | string | null;
  total?: number | string | null;
  receipt_image?: string | null;
  receipt_filename?: string | null;
  created_at?: string | null;
}

interface DbSettingsRow {
  admin_email?: string | null;
  contact_email?: string | null;
  bank_name?: string | null;
  bank_account_number?: string | null;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function isValidEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}

function normalizeSenderWithBrand(rawFrom: string): string {
  const trimmed = rawFrom.trim();
  const angleMatch = trimmed.match(/<([^<>]+)>/);
  const emailOnly = (angleMatch ? angleMatch[1] : trimmed).trim() || 'onboarding@resend.dev';
  return `House of Omotuns <${emailOnly}>`;
}

function formatNairaAmount(value: number): string {
  const safe = Math.max(0, Math.round(Number(value) || 0));
  return `₦${safe.toLocaleString('en-US')}`;
}

function formatLagosDateTime(rawDate?: string | null): string {
  const parsed = rawDate ? new Date(rawDate) : new Date();
  const date = Number.isNaN(parsed.getTime()) ? new Date() : parsed;
  try {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Africa/Lagos',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).formatToParts(date);
    const get = (type: string) => parts.find((p) => p.type === type)?.value || '';
    const day = get('day');
    const month = get('month');
    const year = get('year');
    const rawHour = get('hour');
    const hour = rawHour === '24' ? '00' : rawHour;
    const minute = get('minute');
    if (day && month && year && hour && minute) {
      return `${day} ${month} ${year}, ${hour}:${minute}`;
    }
  } catch {
    // fallback below
  }
  const lagosMs = date.getTime() + 60 * 60 * 1000;
  const d = new Date(lagosMs);
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(d.getUTCDate())} ${months[d.getUTCMonth()]} ${d.getUTCFullYear()}, ${pad(
    d.getUTCHours()
  )}:${pad(d.getUTCMinutes())}`;
}

function resolveReceiptFilename(
  explicitFilename: string | null | undefined,
  receiptImage: string | null | undefined,
  orderNumber: string
): string {
  const cleanName = String(explicitFilename || '').trim();
  if (cleanName) return cleanName;

  const rawImage = String(receiptImage || '').trim();
  if (!rawImage) return 'No receipt uploaded';

  if (rawImage.startsWith('data:application/pdf')) {
    return `${orderNumber}-receipt.pdf`;
  }
  if (rawImage.startsWith('data:image/png')) {
    return `${orderNumber}-receipt.png`;
  }
  if (rawImage.startsWith('data:image/webp')) {
    return `${orderNumber}-receipt.webp`;
  }
  if (rawImage.startsWith('data:image/')) {
    return `${orderNumber}-receipt.jpg`;
  }

  try {
    const urlPath = new URL(rawImage).pathname;
    const lastSeg = urlPath.split('/').filter(Boolean).pop();
    if (lastSeg) return decodeURIComponent(lastSeg);
  } catch {
    // Not a full URL
  }
  return `${orderNumber}-receipt`;
}

async function fetchOrderById(orderId: string): Promise<DbOrderRow | null> {
  const supabaseUrl = (Deno.env.get('SUPABASE_URL') || '').trim().replace(/\/+$/, '');
  const serviceKey = (
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ||
    Deno.env.get('SUPABASE_ANON_KEY') ||
    ''
  ).trim();
  if (!supabaseUrl || !serviceKey || !orderId) return null;

  const res = await fetch(
    `${supabaseUrl}/rest/v1/orders?id=eq.${encodeURIComponent(orderId)}&select=*&limit=1`,
    {
      headers: {
        apikey: serviceKey,
        Authorization: `Bearer ${serviceKey}`,
      },
    }
  );
  if (!res.ok) return null;
  const rows = (await res.json().catch(() => [])) as DbOrderRow[];
  return Array.isArray(rows) && rows.length > 0 ? rows[0] : null;
}

async function fetchStoreSettings(): Promise<DbSettingsRow | null> {
  const supabaseUrl = (Deno.env.get('SUPABASE_URL') || '').trim().replace(/\/+$/, '');
  const serviceKey = (
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ||
    Deno.env.get('SUPABASE_ANON_KEY') ||
    ''
  ).trim();
  if (!supabaseUrl || !serviceKey) return null;

  const res = await fetch(
    `${supabaseUrl}/rest/v1/settings?id=eq.storeConfig&select=admin_email,contact_email,bank_name,bank_account_number&limit=1`,
    {
      headers: {
        apikey: serviceKey,
        Authorization: `Bearer ${serviceKey}`,
      },
    }
  );
  if (!res.ok) return null;
  const rows = (await res.json().catch(() => [])) as DbSettingsRow[];
  return Array.isArray(rows) && rows.length > 0 ? rows[0] : null;
}

async function sendViaResend(
  apiKey: string,
  fromEmail: string,
  to: string,
  subject: string,
  text: string,
  html: string
): Promise<{ sent: boolean; error?: string }> {
  const sendRequest = async (sender: string) => {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: sender,
        to: [to],
        subject,
        text,
        html,
      }),
    });
    if (res.ok) {
      return { sent: true };
    }
    const errBody = await res.text().catch(() => '');
    return { sent: false, status: res.status, error: errBody || `HTTP ${res.status}` };
  };

  const primary = await sendRequest(fromEmail);
  if (primary.sent) return { sent: true };

  if (
    fromEmail !== FALLBACK_FROM_EMAIL &&
    (primary.status === 403 || primary.status === 422)
  ) {
    const retry = await sendRequest(FALLBACK_FROM_EMAIL);
    if (retry.sent) return { sent: true };
    return { sent: false, error: retry.error || primary.error };
  }

  return { sent: false, error: primary.error };
}

Deno.serve(async (req: Request): Promise<Response> => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ ok: false, error: 'Method not allowed' }), {
      status: 405,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  try {
    const body = (await req.json()) as OrderEmailRequest;
    const resendApiKey = (Deno.env.get('RESEND_API_KEY') || '').trim();
    const fromEmail = normalizeSenderWithBrand(
      Deno.env.get('RESEND_FROM_EMAIL') || DEFAULT_FROM_EMAIL
    );
    const envAdminEmail = (Deno.env.get('ADMIN_EMAIL') || DEFAULT_ADMIN_EMAIL).trim();

    if (!resendApiKey) {
      return new Response(
        JSON.stringify({
          ok: false,
          skipped: true,
          customerSent: false,
          adminSent: false,
          error: 'RESEND_API_KEY secret is not configured in Supabase Edge Function Secrets.',
        }),
        {
          status: 200,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        }
      );
    }

    const requestedOrderId = String(body.order_id || body.orderId || '').trim();
    const [dbOrder, dbSettings] = await Promise.all([
      requestedOrderId ? fetchOrderById(requestedOrderId) : Promise.resolve(null),
      fetchStoreSettings(),
    ]);

    const rawDbName = String(dbOrder?.customer_name || body.customerName || '').trim();
    const embeddedOrderMatch = rawDbName.match(/\((HOO?-[A-Z0-9-]+)\)\s*$/i);
    const extractedOrderNum = embeddedOrderMatch?.[1]?.toUpperCase() || '';
    const cleanCustomerName = (
      embeddedOrderMatch
        ? rawDbName.replace(/\s*\((HOO?-[A-Z0-9-]+)\)\s*$/i, '').trim()
        : rawDbName
    ).slice(0, 120) || 'Not provided';

    const orderNumber = (
      String(dbOrder?.order_number || body.orderNumber || extractedOrderNum || '').trim() ||
      (requestedOrderId ? `HO-${requestedOrderId.slice(0, 8).toUpperCase()}` : 'Not provided')
    ).slice(0, 60);

    const formattedDateTime = formatLagosDateTime(dbOrder?.created_at);

    const customerEmail = String(dbOrder?.customer_email || body.customerEmail || '')
      .trim()
      .slice(0, 140);
    const customerPhone =
      String(dbOrder?.customer_phone || dbOrder?.phone || body.customerPhone || '')
        .trim()
        .slice(0, 40) || 'Not provided';

    const structuredAddress = [dbOrder?.address, dbOrder?.city || dbOrder?.customer_city, dbOrder?.state]
      .map((part) => String(part || '').trim())
      .filter(Boolean)
      .join(' | ');
    const fallbackAddress = String(
      dbOrder?.customer_address || body.address || ''
    ).trim();
    const cityFallback = String(dbOrder?.customer_city || '').trim();
    const combinedFallbackAddress =
      fallbackAddress &&
      cityFallback &&
      !fallbackAddress.toLowerCase().includes(cityFallback.toLowerCase())
        ? `${fallbackAddress} | ${cityFallback}`
        : fallbackAddress || cityFallback;

    const fullAddress =
      (structuredAddress || combinedFallbackAddress || 'Not provided').slice(0, 400);

    const dbItems = Array.isArray(dbOrder?.items) ? dbOrder!.items : [];
    const productLines =
      dbItems.length > 0
        ? dbItems.map((it, idx) => {
            const name = String(it?.name || 'Item').trim() || 'Item';
            const qty = Math.max(1, Math.floor(Number(it?.quantity) || 1));
            const price = Math.max(0, Number(it?.price) || 0);
            const lineTotal = price * qty;
            return `${idx + 1}. ${name} - Qty: ${qty} x ${formatNairaAmount(
              price
            )} = ${formatNairaAmount(lineTotal)}`;
          })
        : [String(body.itemsSummary || '').trim() || 'Not provided'];

    const computedItemsSubtotal = dbItems.reduce((sum, it) => {
      const qty = Math.max(1, Math.floor(Number(it?.quantity) || 1));
      const price = Math.max(0, Number(it?.price) || 0);
      return sum + price * qty;
    }, 0);

    const totalNumeric = Math.max(
      0,
      Number(dbOrder?.total ?? body.total ?? computedItemsSubtotal) || 0
    );
    const subtotalNumeric = Math.max(
      0,
      Number(
        dbOrder?.subtotal ?? body.subtotal ?? (computedItemsSubtotal > 0 ? computedItemsSubtotal : totalNumeric)
      ) || 0
    );
    const deliveryFeeNumeric = Math.max(
      0,
      Number(
        dbOrder?.delivery_fee ??
          body.deliveryFee ??
          Math.max(0, totalNumeric - subtotalNumeric)
      ) || 0
    );

    const formattedSubtotal = formatNairaAmount(subtotalNumeric);
    const formattedDeliveryFee = formatNairaAmount(deliveryFeeNumeric);
    const formattedTotal = formatNairaAmount(totalNumeric);

    const rawBankName = String(dbSettings?.bank_name || DEFAULT_BANK_NAME).trim();
    const bankName =
      rawBankName.toUpperCase() === 'MONIEPOINT' ? 'Moniepoint' : rawBankName || DEFAULT_BANK_NAME;
    const bankAccountNumber =
      String(dbSettings?.bank_account_number || '').trim() || DEFAULT_BANK_ACCOUNT;

    const receiptLabel = resolveReceiptFilename(
      dbOrder?.receipt_filename || body.receiptFilename,
      dbOrder?.receipt_image,
      orderNumber
    );
    const paymentMethodText = `BANK TRANSFER (${bankName} - ${bankAccountNumber}) - Receipt: ${receiptLabel}`;

    const fullSummaryText = [
      'NEW ORDER RECEIVED - House of Omotuns Store',
      `Order Number: ${orderNumber}`,
      `Date & Time: ${formattedDateTime}`,
      'CUSTOMER DETAILS',
      `Name: ${cleanCustomerName}`,
      `Phone: ${customerPhone}`,
      `Delivery Address: ${fullAddress}`,
      'PRODUCTS ORDERED',
      ...productLines,
      `Subtotal: ${formattedSubtotal}`,
      `Delivery Fee: ${formattedDeliveryFee}`,
      `TOTAL PRICE: ${formattedTotal}`,
      `Payment Method: ${paymentMethodText}`,
      'Status: Pending',
    ].join('\n');

    const productsHtml = productLines.map((line) => escapeHtml(line)).join('<br />');

    const emailHtml = `<!DOCTYPE html>
<html>
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>NEW ORDER RECEIVED - House of Omotuns - Order ${escapeHtml(orderNumber)}</title>
  </head>
  <body style="margin:0;padding:16px;background-color:#f8fafc;font-family:Arial,Helvetica,sans-serif;color:#111827;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:640px;margin:0 auto;background-color:#ffffff;border-collapse:collapse;border:1px solid #cbd5e1;">
      <thead>
        <tr>
          <th align="left" style="width:34%;padding:12px 14px;background-color:#1a3a8a;color:#ffffff;font-size:14px;font-weight:700;border:1px solid #1a3a8a;">Name</th>
          <th align="left" style="width:66%;padding:12px 14px;background-color:#1a3a8a;color:#ffffff;font-size:14px;font-weight:700;border:1px solid #1a3a8a;">Value</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td style="padding:10px 14px;border:1px solid #cbd5e1;font-weight:600;font-size:13px;background-color:#f8fafc;vertical-align:top;">Order Number</td>
          <td style="padding:10px 14px;border:1px solid #cbd5e1;font-size:13px;vertical-align:top;">${escapeHtml(orderNumber)}</td>
        </tr>
        <tr>
          <td style="padding:10px 14px;border:1px solid #cbd5e1;font-weight:600;font-size:13px;background-color:#f8fafc;vertical-align:top;">Date &amp; Time</td>
          <td style="padding:10px 14px;border:1px solid #cbd5e1;font-size:13px;vertical-align:top;">${escapeHtml(formattedDateTime)}</td>
        </tr>
        <tr>
          <td style="padding:10px 14px;border:1px solid #cbd5e1;font-weight:600;font-size:13px;background-color:#f8fafc;vertical-align:top;">Customer Name</td>
          <td style="padding:10px 14px;border:1px solid #cbd5e1;font-size:13px;vertical-align:top;">${escapeHtml(cleanCustomerName)}</td>
        </tr>
        <tr>
          <td style="padding:10px 14px;border:1px solid #cbd5e1;font-weight:600;font-size:13px;background-color:#f8fafc;vertical-align:top;">Customer Phone</td>
          <td style="padding:10px 14px;border:1px solid #cbd5e1;font-size:13px;vertical-align:top;">${escapeHtml(customerPhone)}</td>
        </tr>
        <tr>
          <td style="padding:10px 14px;border:1px solid #cbd5e1;font-weight:600;font-size:13px;background-color:#f8fafc;vertical-align:top;">Delivery Address</td>
          <td style="padding:10px 14px;border:1px solid #cbd5e1;font-size:13px;vertical-align:top;">${escapeHtml(fullAddress)}</td>
        </tr>
        <tr>
          <td style="padding:10px 14px;border:1px solid #cbd5e1;font-weight:600;font-size:13px;background-color:#f8fafc;vertical-align:top;">Products Ordered</td>
          <td style="padding:10px 14px;border:1px solid #cbd5e1;font-size:13px;line-height:1.6;vertical-align:top;">${productsHtml}</td>
        </tr>
        <tr>
          <td style="padding:10px 14px;border:1px solid #cbd5e1;font-weight:600;font-size:13px;background-color:#f8fafc;vertical-align:top;">Total Price</td>
          <td style="padding:10px 14px;border:1px solid #cbd5e1;font-size:14px;font-weight:700;vertical-align:top;"><strong>${escapeHtml(formattedTotal)}</strong></td>
        </tr>
        <tr>
          <td style="padding:10px 14px;border:1px solid #cbd5e1;font-weight:600;font-size:13px;background-color:#f8fafc;vertical-align:top;">Payment Method</td>
          <td style="padding:10px 14px;border:1px solid #cbd5e1;font-size:13px;vertical-align:top;">${escapeHtml(paymentMethodText)}</td>
        </tr>
        <tr>
          <td style="padding:10px 14px;border:1px solid #cbd5e1;font-weight:600;font-size:13px;background-color:#f8fafc;vertical-align:top;">Full Summary</td>
          <td style="padding:10px 14px;border:1px solid #cbd5e1;font-size:12px;vertical-align:top;"><pre style="margin:0;white-space:pre-wrap;font-family:Consolas,Monaco,'Courier New',monospace;font-size:12px;line-height:1.5;color:#111827;">${escapeHtml(fullSummaryText)}</pre></td>
        </tr>
      </tbody>
    </table>
  </body>
</html>`;

    const subject = `NEW ORDER RECEIVED - House of Omotuns - Order ${orderNumber}`;

    const requestedAdmin = String(body.adminEmail || '').trim().slice(0, 140);
    const settingsAdmin = String(dbSettings?.admin_email || '').trim().slice(0, 140);
    const targetAdminEmail = isValidEmail(requestedAdmin)
      ? requestedAdmin
      : isValidEmail(settingsAdmin)
      ? settingsAdmin
      : envAdminEmail;

    const tasks: Array<Promise<{ kind: 'customer' | 'admin'; sent: boolean; error?: string }>> = [];

    if (isValidEmail(customerEmail)) {
      tasks.push(
        sendViaResend(
          resendApiKey,
          fromEmail,
          customerEmail,
          subject,
          fullSummaryText,
          emailHtml
        ).then((r) => ({ kind: 'customer', ...r }))
      );
    }

    if (isValidEmail(targetAdminEmail)) {
      tasks.push(
        sendViaResend(
          resendApiKey,
          fromEmail,
          targetAdminEmail,
          subject,
          fullSummaryText,
          emailHtml
        ).then((r) => ({ kind: 'admin', ...r }))
      );
    }

    const results = await Promise.all(tasks);
    const customerRes = results.find((r) => r.kind === 'customer');
    const adminRes = results.find((r) => r.kind === 'admin');
    const customerSent = Boolean(customerRes?.sent);
    const adminSent = Boolean(adminRes?.sent);

    return new Response(
      JSON.stringify({
        ok: customerSent || adminSent,
        customerSent,
        adminSent,
        errors: results.filter((r) => !r.sent && r.error).map((r) => `${r.kind}: ${r.error}`),
      }),
      {
        status: 200,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      }
    );
  } catch (err) {
    return new Response(
      JSON.stringify({
        ok: false,
        customerSent: false,
        adminSent: false,
        error: err instanceof Error ? err.message : 'Unable to send order email',
      }),
      {
        status: 200,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      }
    );
  }
});
