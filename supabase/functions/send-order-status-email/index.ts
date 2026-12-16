// Supabase Edge Function: send-order-status-email
// Sends a Resend status-update email to Customer when Admin updates an order status.

declare const Deno: {
  env: { get(key: string): string | undefined };
  serve: (handler: (req: Request) => Response | Promise<Response>) => void;
};

const DEFAULT_FROM_EMAIL = 'House of Omotuns <onboarding@resend.dev>';

const corsHeaders: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

interface OrderStatusEmailRequest {
  order_id?: string;
  orderId?: string;
  new_status?: string;
  newStatus?: string;
}

interface DbOrderRow {
  id: string;
  order_number?: string | null;
  customer_name?: string | null;
  customer_email?: string | null;
  total?: number | string | null;
  status?: string | null;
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

function getStatusMessage(status: string, orderRef: string): { subject: string; message: string } {
  switch (status) {
    case 'Paid':
      return {
        subject: `Payment Confirmed for Order #${orderRef} - House of Omotuns`,
        message: `Great news! Your payment for order #${orderRef} has been confirmed.`,
      };
    case 'Processing':
      return {
        subject: `Order #${orderRef} is Now Processing - House of Omotuns`,
        message: `Your order #${orderRef} is now being packed and prepared for fulfillment.`,
      };
    case 'Shipped':
      return {
        subject: `Order #${orderRef} Has Been Shipped - House of Omotuns`,
        message: `Your order #${orderRef} has been shipped and is on its way to you.`,
      };
    case 'Ready for Pickup':
      return {
        subject: `Order #${orderRef} is Ready for Pickup - House of Omotuns`,
        message: `Your order #${orderRef} is ready for pickup at our store (No. 10, Oke Street, Ahmadiyah Bus-Stop, Ojokoro LCDA, Lagos State).`,
      };
    case 'Delivered':
      return {
        subject: `Order #${orderRef} Delivered - House of Omotuns`,
        message: `Your order #${orderRef} has been delivered. Thank you for shopping with House of Omotuns!`,
      };
    default:
      return {
        subject: `Order #${orderRef} Status Update: ${status} - House of Omotuns`,
        message: `Your order #${orderRef} status has been updated to: ${status}.`,
      };
  }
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
    const body = (await req.json()) as OrderStatusEmailRequest;
    const resendApiKey = (Deno.env.get('RESEND_API_KEY') || '').trim();
    const fromEmail = (Deno.env.get('RESEND_FROM_EMAIL') || DEFAULT_FROM_EMAIL).trim();
    const orderId = String(body.order_id || body.orderId || '').trim();
    const newStatus = String(body.new_status || body.newStatus || '').trim();

    if (!resendApiKey || !orderId || !newStatus) {
      return new Response(
        JSON.stringify({
          ok: false,
          skipped: true,
          error: 'Missing RESEND_API_KEY, order_id, or new_status.',
        }),
        {
          status: 200,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        }
      );
    }

    const dbOrder = await fetchOrderById(orderId);
    const customerEmail = String(dbOrder?.customer_email || '').trim();
    if (!isValidEmail(customerEmail)) {
      return new Response(
        JSON.stringify({ ok: false, skipped: true, error: 'Customer email not found.' }),
        {
          status: 200,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        }
      );
    }

    const rawName = String(dbOrder?.customer_name || 'Customer').trim();
    const embeddedMatch = rawName.match(/\((HOO-[A-Z0-9-]+)\)\s*$/i);
    const orderRef = String(dbOrder?.order_number || embeddedMatch?.[1] || orderId).trim();
    const customerName = embeddedMatch
      ? rawName.replace(/\s*\(HOO-[A-Z0-9-]+\)\s*$/i, '').trim() || rawName
      : rawName;
    const numericTotal = Math.max(0, Number(dbOrder?.total || 0) || 0);
    const formattedTotal = numericTotal.toLocaleString('en-NG');
    const { subject, message } = getStatusMessage(newStatus, orderRef);

    const html = `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 24px; color: #18181b; border: 1px solid #f4d2e0; border-radius: 16px;">
        <h2 style="margin: 0 0 12px; color: #0a0a0a;">House of Omotuns</h2>
        <p style="font-size: 14px; margin: 0 0 12px;">Hello ${escapeHtml(customerName)},</p>
        <p style="font-size: 15px; line-height: 1.6; margin: 0 0 16px;">${escapeHtml(message)}</p>
        <div style="background: #fff1f2; border-radius: 12px; padding: 14px; font-size: 13px; color: #3f3f46;">
          <p style="margin: 0 0 6px;"><strong>Order #:</strong> ${escapeHtml(orderRef)}</p>
          <p style="margin: 0 0 6px;"><strong>Status:</strong> ${escapeHtml(newStatus)}</p>
          <p style="margin: 0;"><strong>Total:</strong> ₦${escapeHtml(formattedTotal)}</p>
        </div>
        <p style="font-size: 12px; color: #71717a; margin: 16px 0 0;">House of Omotuns — Shop Smart... Live Stylish...</p>
      </div>
    `;

    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${resendApiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: fromEmail,
        to: [customerEmail],
        subject,
        text: `Hello ${customerName},\n\n${message}\n\nOrder #: ${orderRef}\nStatus: ${newStatus}\nTotal: ₦${formattedTotal}\n\nHouse of Omotuns`,
        html,
      }),
    });

    if (!res.ok) {
      const errBody = await res.text().catch(() => '');
      return new Response(
        JSON.stringify({ ok: false, error: errBody || `HTTP ${res.status}` }),
        {
          status: 200,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        }
      );
    }

    return new Response(JSON.stringify({ ok: true }), {
      status: 200,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (err) {
    return new Response(
      JSON.stringify({
        ok: false,
        error: err instanceof Error ? err.message : 'Unable to send order status email',
      }),
      {
        status: 200,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      }
    );
  }
});
