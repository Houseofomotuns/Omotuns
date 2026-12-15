import { STORE_ADDRESS } from '../data/seedData';
import { SUPABASE_ANON_KEY, SUPABASE_URL } from '../lib/supabase';
import { ADMIN_EMAIL, Order } from '../types';
import { formatNaira } from './format';

const SENT_RECEIPTS_KEY = 'hoo_sent_email_receipts_v1';

export function getOrderTrackingUrl(order: Pick<Order, 'orderNumber' | 'customerEmail'>): string {
  const origin =
    typeof window !== 'undefined' && window.location.origin
      ? window.location.origin
      : 'https://houseofomotuns.com';
  return `${origin}/?track=${encodeURIComponent(order.orderNumber)}&email=${encodeURIComponent(order.customerEmail)}`;
}

export function buildOrderConfirmationEmail(order: Order): {
  subject: string;
  body: string;
  trackingUrl: string;
  mailtoHref: string;
} {
  const trackingUrl = getOrderTrackingUrl(order);
  const itemsLines = order.items
    .map(
      (item, idx) =>
        `${idx + 1}. ${item.name} (${item.size} / ${item.color}) x${item.quantity} — ${formatNaira(
          item.price * item.quantity
        )}`
    )
    .join('\n');

  const isPickup = order.deliveryMethod === 'Pick up in store' || order.deliveryMethod === 'Pickup';
  const subject = `House of Omotuns Order Confirmation — ${order.orderNumber}`;
  const body = [
    `Hello ${order.customerName},`,
    '',
    'Thank you for shopping with House of Omotuns!',
    '',
    `Order ID: ${order.orderNumber}`,
    `Payment Method: ${order.paymentMethod}`,
    `Payment Status: ${order.paymentStatus}`,
    `Delivery Status: ${order.status}`,
    '',
    'Items Ordered:',
    itemsLines,
    '',
    `Subtotal: ${formatNaira(order.subtotal)}`,
    `Delivery Fee (${order.deliveryMethod}): ${
      order.deliveryFee === 0 ? 'Free' : formatNaira(order.deliveryFee)
    }`,
    ...(order.waybillFee && order.waybillFee > 0
      ? [`Waybill Park Drop-off Fee: ${formatNaira(order.waybillFee)}`]
      : []),
    `Total Amount: ${formatNaira(order.total)}`,
    '',
    `Delivery Address: ${order.address}${
      !isPickup && order.city ? `, ${order.city}, ${order.state}` : ''
    }`,
    ...(order.recipientIsMe === false && order.recipientName
      ? [`Recipient: ${order.recipientName} (${order.recipientPhone || ''})`]
      : []),
    ...(order.orderNote ? [`Order Note: ${order.orderNote}`] : []),
    '',
    `Track Your Order Live: ${trackingUrl}`,
    '',
    'Bank Transfer Account:',
    'Bank: MONIEPOINT | Account Name: OMOTUNS BEAUTY WORLD | Account Number: 5362806791',
    '',
    'Need help?',
    'Call Us: +234 808 372 3275',
    'WhatsApp: +234 802 666 4757 (https://wa.me/2348026664757)',
    'Email: houseofomotuns@gmail.com',
    `Address: ${STORE_ADDRESS}`,
    '',
    'House of Omotuns — Shop Smart... Live Stylish...',
  ].join('\n');

  const mailtoHref = `mailto:${encodeURIComponent(
    order.customerEmail
  )}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;

  return { subject, body, trackingUrl, mailtoHref };
}

export async function sendOrderNotificationEmails(
  order: Order,
  adminEmail: string = ADMIN_EMAIL
): Promise<{ customerSent: boolean; adminSent: boolean }> {
  try {
    const isPickup = order.deliveryMethod === 'Pick up in store' || order.deliveryMethod === 'Pickup';
    const fullAddress = `${order.address}${
      !isPickup && order.city ? `, ${order.city}, ${order.state}` : ''
    }`;
    const itemsSummary = order.items
      .map((item) => `${item.quantity}x ${item.name} (${item.color}/${item.size})`)
      .join(', ');

    const payload = {
      orderId: order.id,
      orderNumber: order.orderNumber,
      customerName: order.customerName,
      customerEmail: order.customerEmail,
      customerPhone: order.customerPhone,
      total: order.total,
      itemsSummary,
      address: fullAddress,
      adminEmail: (adminEmail || ADMIN_EMAIL).trim() || ADMIN_EMAIL,
    };

    // Send via Supabase Edge Function "send-order-email" (Resend API key stored in Supabase Secrets)
    if (SUPABASE_URL && SUPABASE_ANON_KEY) {
      const edgeRes = await fetch(`${SUPABASE_URL}/functions/v1/send-order-email`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          apikey: SUPABASE_ANON_KEY,
          Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
        },
        body: JSON.stringify(payload),
      });
      if (edgeRes.ok) {
        const data = (await edgeRes.json().catch(() => ({}))) as {
          ok?: boolean;
          customerSent?: boolean;
          adminSent?: boolean;
        };
        return {
          customerSent: Boolean(data.customerSent),
          adminSent: Boolean(data.adminSent),
        };
      }
    }
  } catch {
    // Never block order placement if email delivery fails
  }
  return { customerSent: false, adminSent: false };
}

export async function dispatchOrderConfirmationEmail(
  order: Order,
  adminEmail?: string
): Promise<{
  delivered: boolean;
  trackingUrl: string;
  mailtoHref: string;
  body: string;
}> {
  const emailContent = buildOrderConfirmationEmail(order);

  try {
    const raw = localStorage.getItem(SENT_RECEIPTS_KEY);
    const parsed = raw ? (JSON.parse(raw) as Record<string, string>) : {};
    parsed[order.id] = new Date().toISOString();
    localStorage.setItem(SENT_RECEIPTS_KEY, JSON.stringify(parsed));
  } catch {
    // ignore storage errors
  }

  const emailResult = await sendOrderNotificationEmails(order, adminEmail);
  let delivered = emailResult.customerSent || emailResult.adminSent;

  // Optional webhook endpoint if configured via environment variable
  const webhookUrl = import.meta.env.VITE_ORDER_EMAIL_WEBHOOK as string | undefined;
  if (!delivered && webhookUrl && webhookUrl.startsWith('http')) {
    try {
      const res = await fetch(webhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          to: order.customerEmail,
          subject: emailContent.subject,
          text: emailContent.body,
          orderId: order.orderNumber,
          trackingUrl: emailContent.trackingUrl,
          items: order.items,
          total: order.total,
        }),
      });
      delivered = res.ok;
    } catch {
      delivered = false;
    }
  }

  return {
    delivered,
    trackingUrl: emailContent.trackingUrl,
    mailtoHref: emailContent.mailtoHref,
    body: emailContent.body,
  };
}
