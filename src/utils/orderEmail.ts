import { STORE_ADDRESS } from '../data/seedData';
import { supabase } from '../lib/supabase';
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

function formatLagosOrderDate(rawDate?: unknown): string {
  const parsed =
    typeof rawDate === 'string' || typeof rawDate === 'number'
      ? new Date(rawDate)
      : rawDate instanceof Date
      ? rawDate
      : new Date();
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
    // ignore Intl errors
  }
  return date.toISOString();
}

export function buildOrderConfirmationEmail(order: Order): {
  subject: string;
  body: string;
  trackingUrl: string;
  mailtoHref: string;
} {
  const trackingUrl = getOrderTrackingUrl(order);
  const orderNumber = order.orderNumber || order.id || 'Not provided';
  const formattedDateTime = formatLagosOrderDate(order.createdAt);
  const customerName = order.customerName?.trim() || 'Not provided';
  const customerPhone = order.customerPhone?.trim() || 'Not provided';
  const fullAddress =
    [order.address, order.city, order.state]
      .map((part) => String(part || '').trim())
      .filter(Boolean)
      .join(' | ') || 'Not provided';

  const productLines =
    order.items.length > 0
      ? order.items.map(
          (item, idx) =>
            `${idx + 1}. ${item.name} - Qty: ${item.quantity} x ${formatNaira(
              item.price
            )} = ${formatNaira(item.price * item.quantity)}`
        )
      : ['Not provided'];

  const receiptLabel = order.receiptImage
    ? order.receiptImage.startsWith('data:application/pdf')
      ? `${orderNumber}-receipt.pdf`
      : `${orderNumber}-receipt.jpg`
    : 'No receipt uploaded';

  const subject = `NEW ORDER RECEIVED - House of Omotuns - Order ${orderNumber}`;
  const body = [
    'NEW ORDER RECEIVED - House of Omotuns Store',
    `Order Number: ${orderNumber}`,
    `Date & Time: ${formattedDateTime}`,
    'CUSTOMER DETAILS',
    `Name: ${customerName}`,
    `Phone: ${customerPhone}`,
    `Delivery Address: ${fullAddress}`,
    'PRODUCTS ORDERED',
    ...productLines,
    `Subtotal: ${formatNaira(order.subtotal)}`,
    `Delivery Fee: ${formatNaira(order.deliveryFee + (order.waybillFee || 0))}`,
    `TOTAL PRICE: ${formatNaira(order.total)}`,
    `Payment Method: BANK TRANSFER (Moniepoint - 5362806791) - Receipt: ${receiptLabel}`,
    'Status: Pending',
    '',
    `Track Your Order: ${trackingUrl}`,
    `Address: ${STORE_ADDRESS}`,
  ].join('\n');

  const mailtoHref = `mailto:${encodeURIComponent(
    order.customerEmail
  )}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;

  return { subject, body, trackingUrl, mailtoHref };
}

export async function sendOrderNotificationEmails(
  orderOrId: Pick<Order, 'id'> | string
): Promise<{ customerSent: boolean; adminSent: boolean }> {
  const orderId =
    typeof orderOrId === 'string'
      ? orderOrId.trim()
      : String(orderOrId?.id || '').trim();
  if (!orderId) {
    return { customerSent: false, adminSent: false };
  }

  try {
    // Call Edge Function "send-order-email" with ONLY order_id
    const { data, error } = await supabase.functions.invoke('send-order-email', {
      body: { order_id: orderId },
    });
    if (error) {
      console.log('send-order-email error:', error);
      return { customerSent: false, adminSent: false };
    }
    const resData = (data || {}) as {
      ok?: boolean;
      customerSent?: boolean;
      adminSent?: boolean;
    };
    const okFlag = Boolean(resData.ok ?? true);
    return {
      customerSent: Boolean(resData.customerSent ?? okFlag),
      adminSent: Boolean(resData.adminSent ?? okFlag),
    };
  } catch (err) {
    console.log('send-order-email error:', err);
  }
  return { customerSent: false, adminSent: false };
}

export async function sendOrderStatusEmail(
  orderId: string,
  newStatus: string
): Promise<boolean> {
  const cleanId = String(orderId || '').trim();
  const cleanStatus = String(newStatus || '').trim();
  if (!cleanId || !cleanStatus) return false;

  try {
    const { data, error } = await supabase.functions.invoke('send-order-status-email', {
      body: { order_id: cleanId, new_status: cleanStatus },
    });
    if (error) {
      console.log('send-order-status-email error:', error);
      return false;
    }
    const resData = (data || {}) as { ok?: boolean };
    return Boolean(resData.ok ?? true);
  } catch (err) {
    console.log('send-order-status-email error:', err);
    return false;
  }
}

export async function dispatchOrderConfirmationEmail(
  order: Order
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

  const emailResult = await sendOrderNotificationEmails(order.id);
  const delivered = emailResult.customerSent || emailResult.adminSent;

  return {
    delivered,
    trackingUrl: emailContent.trackingUrl,
    mailtoHref: emailContent.mailtoHref,
    body: emailContent.body,
  };
}
