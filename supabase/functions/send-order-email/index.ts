// Supabase Edge Function: send-order-email
// Sends immediate Resend emails to both Customer and Admin when an order is placed.

declare const Deno: {
  env: { get(key: string): string | undefined };
  serve: (handler: (req: Request) => Response | Promise<Response>) => void;
};

const DEFAULT_ADMIN_EMAIL = 'houseofomotuns@gmail.com';
const DEFAULT_FROM_EMAIL = 'House of Omotuns <onboarding@resend.dev>';
const FALLBACK_FROM_EMAIL = 'House of Omotuns <onboarding@resend.dev>';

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
  itemsSummary?: string;
  address?: string;
  adminEmail?: string;
}

interface DbOrderRow {
  id: string;
  order_number?: string | null;
  customer_name?: string | null;
  customer_email?: string | null;
  customer_phone?: string | null;
  phone?: string | null;
  customer_address?: string | null;
  address?: string | null;
  items?: Array<{
    name?: string;
    quantity?: number;
    color?: string;
    size?: string;
  }> | null;
  total?: number | string | null;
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
    const fromEmail = (Deno.env.get('RESEND_FROM_EMAIL') || DEFAULT_FROM_EMAIL).trim();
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
    const dbOrder = requestedOrderId ? await fetchOrderById(requestedOrderId) : null;

    const dbItemsSummary = Array.isArray(dbOrder?.items)
      ? dbOrder!.items
          .map((it) => `${it.quantity || 1}x ${it.name || 'Item'} (${it.color || 'Default'}/${it.size || 'One Size'})`)
          .join(', ')
      : '';

    const orderNumber = String(
      dbOrder?.order_number || body.orderNumber || requestedOrderId || 'HOO-ORDER'
    )
      .trim()
      .slice(0, 60);
    const customerName = String(dbOrder?.customer_name || body.customerName || 'Customer')
      .trim()
      .slice(0, 120);
    const customerEmail = String(dbOrder?.customer_email || body.customerEmail || '')
      .trim()
      .slice(0, 140);
    const customerPhone = String(
      dbOrder?.customer_phone || dbOrder?.phone || body.customerPhone || 'N/A'
    )
      .trim()
      .slice(0, 40);
    const numericTotal = Math.max(0, Number(dbOrder?.total ?? body.total) || 0);
    const formattedTotal = numericTotal.toLocaleString('en-NG');
    const itemsSummary = String(dbItemsSummary || body.itemsSummary || 'Order items')
      .trim()
      .slice(0, 1500);
    const fullAddress = String(
      dbOrder?.customer_address || dbOrder?.address || body.address || 'Not provided'
    )
      .trim()
      .slice(0, 400);

    const requestedAdmin = String(body.adminEmail || '').trim().slice(0, 140);
    const targetAdminEmail = isValidEmail(requestedAdmin) ? requestedAdmin : envAdminEmail;

    const customerMessage = `Thank you, we received your order #${orderNumber}. Total ₦${formattedTotal}. We will contact you for delivery - House of Omotuns`;
    const adminMessage = `New Order #${orderNumber} from ${customerName} - ${customerPhone} - ₦${formattedTotal} - Items: ${itemsSummary} - Address: ${fullAddress}`;

    const tasks: Array<Promise<{ kind: 'customer' | 'admin'; sent: boolean; error?: string }>> = [];

    if (isValidEmail(customerEmail)) {
      const customerHtml = `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 24px; color: #18181b; border: 1px solid #f4d2e0; border-radius: 16px;">
          <h2 style="margin: 0 0 12px; color: #0a0a0a;">House of Omotuns</h2>
          <p style="font-size: 15px; line-height: 1.6; margin: 0 0 16px;">${escapeHtml(customerMessage)}</p>
          <div style="background: #fff1f2; border-radius: 12px; padding: 14px; font-size: 13px; color: #3f3f46;">
            <p style="margin: 0 0 6px;"><strong>Order #:</strong> ${escapeHtml(orderNumber)}</p>
            <p style="margin: 0 0 6px;"><strong>Items:</strong> ${escapeHtml(itemsSummary)}</p>
            <p style="margin: 0;"><strong>Delivery Address:</strong> ${escapeHtml(fullAddress)}</p>
          </div>
        </div>
      `;
      tasks.push(
        sendViaResend(
          resendApiKey,
          fromEmail,
          customerEmail,
          `Order Received #${orderNumber} - House of Omotuns`,
          customerMessage,
          customerHtml
        ).then((r) => ({ kind: 'customer', ...r }))
      );
    }

    if (isValidEmail(targetAdminEmail)) {
      const adminHtml = `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 24px; color: #18181b; border: 1px solid #d4af37; border-radius: 16px;">
          <h2 style="margin: 0 0 12px; color: #0a0a0a;">New Order Alert — House of Omotuns</h2>
          <p style="font-size: 15px; line-height: 1.6; margin: 0 0 16px;">${escapeHtml(adminMessage)}</p>
          <div style="background: #fffbeb; border: 1px solid #fde68a; border-radius: 12px; padding: 14px; font-size: 13px; color: #3f3f46;">
            <p style="margin: 0 0 6px;"><strong>Customer:</strong> ${escapeHtml(customerName)} (${escapeHtml(customerPhone)})</p>
            <p style="margin: 0 0 6px;"><strong>Email:</strong> ${escapeHtml(customerEmail || 'N/A')}</p>
            <p style="margin: 0 0 6px;"><strong>Total:</strong> ₦${escapeHtml(formattedTotal)}</p>
            <p style="margin: 0 0 6px;"><strong>Items:</strong> ${escapeHtml(itemsSummary)}</p>
            <p style="margin: 0;"><strong>Address:</strong> ${escapeHtml(fullAddress)}</p>
          </div>
        </div>
      `;
      tasks.push(
        sendViaResend(
          resendApiKey,
          fromEmail,
          targetAdminEmail,
          `New Order #${orderNumber} from ${customerName} - ₦${formattedTotal}`,
          adminMessage,
          adminHtml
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
