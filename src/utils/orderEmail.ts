import { STORE_ADDRESS } from '../data/seedData';
import { Order } from '../types';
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

export async function dispatchOrderConfirmationEmail(order: Order): Promise<{
  delivered: boolean;
  trackingUrl: string;
  mailtoHref: string;
  body: string;
}> {
  const emailContent = buildOrderConfirmationEmail(order);

  // Record confirmation payload locally so customer/admin can inspect or resend anytime
  try {
    const raw = localStorage.getItem(SENT_RECEIPTS_KEY);
    const parsed = raw ? (JSON.parse(raw) as Record<string, string>) : {};
    parsed[order.id] = new Date().toISOString();
    localStorage.setItem(SENT_RECEIPTS_KEY, JSON.stringify(parsed));
  } catch {
    // ignore storage errors
  }

  // Optional webhook endpoint if configured via environment variable
  const webhookUrl = import.meta.env.VITE_ORDER_EMAIL_WEBHOOK as string | undefined;
  let delivered = false;
  if (webhookUrl && webhookUrl.startsWith('http')) {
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
