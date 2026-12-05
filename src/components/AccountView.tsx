import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  FileText,
  Heart,
  Lock,
  LogOut,
  Mail,
  MapPin,
  MessageCircle,
  Package,
  Phone,
  Search,
  ShieldCheck,
  Star,
  Truck,
  User as UserIcon,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import {
  STORE_ADDRESS,
  isDeletedStuckOrder,
  makeTrackingLookupKey,
  matchesOrderReferenceOrId,
} from '../data/seedData';
import { db } from '../lib/firebase';
import { BRAND_LOGO_URL, NIGERIAN_STATES, Order, OrderStatus } from '../types';
import { formatDateTime, formatNaira } from '../utils/format';
import { ProductCard } from './ProductCard';

interface TimelineStep {
  key: string;
  label: string;
  sublabel?: string;
  done: boolean;
  active: boolean;
  locked: boolean;
}

function getTimelineSteps(order: Order): TimelineStep[] {
  const st = String(order.status || '').trim().toLowerCase();
  const ps = String(order.paymentStatus || '').trim().toLowerCase();
  const pm = String(order.paymentMethod || '').trim().toLowerCase();

  const statusRankMap: Record<string, number> = {
    ordered: 1,
    processing: 2,
    shipped: 3,
    'ready for pickup': 3,
    'out for delivery': 4,
    'picked up': 5,
    delivered: 5,
    cancelled: -1,
  };
  const rawRank = statusRankMap[st] ?? 1;

  const isDelivered = st === 'delivered' || st === 'picked up';
  const isDispatchedOrBeyond = rawRank >= 3; // Shipped, Ready for Pickup, Out for Delivery, Delivered, Picked Up
  const isRejected = ps === 'payment rejected' && !isDelivered && !isDispatchedOrBeyond;
  const isPaid =
    !isRejected &&
    (ps === 'paid' ||
      ps.startsWith('paid -') ||
      ps.includes('paid') ||
      pm.includes('paystack') ||
      isDelivered ||
      isDispatchedOrBeyond);

  const isPickup =
    order.deliveryMethod === 'Pick up in store' || order.deliveryMethod === 'Pickup';

  // Processing and beyond stay locked only while payment is NOT verified (and not yet shipped/delivered)
  const rank = isPaid ? Math.max(1, rawRank) : 1;

  return [
    {
      key: 'placed',
      label: 'Order Placed',
      done: true,
      active: false,
      locked: false,
    },
    {
      key: 'verified',
      label: isPaid
        ? 'Payment Verified'
        : isRejected
        ? 'Verification Failed'
        : 'Admin Verifying Payment',
      sublabel: isPaid ? undefined : isRejected ? 'Contact WhatsApp' : 'Waiting',
      done: isPaid,
      active: !isPaid,
      locked: false,
    },
    {
      key: 'processing',
      label: 'Order Confirmed',
      sublabel: !isPaid ? 'Locked until Admin confirms' : undefined,
      done: isPaid && rank >= 2,
      active: isPaid && rank === 1,
      locked: !isPaid,
    },
    {
      key: 'dispatch',
      label: isPickup ? 'Ready for Pickup' : 'Shipped',
      done: isPaid && rank >= 3,
      active: isPaid && rank === 2,
      locked: !isPaid,
    },
    {
      key: 'out',
      label: isPickup ? 'Pickup Counter' : 'Out for Delivery',
      done: isPaid && rank >= 4,
      active: isPaid && rank === 3,
      locked: !isPaid,
    },
    {
      key: 'delivered',
      label: isPickup ? 'Picked Up' : 'Delivered',
      done: isPaid && rank >= 5,
      active: false,
      locked: !isPaid,
    },
  ];
}

function getOrderTimestampMs(ts: unknown): number {
  if (!ts) return Date.now();
  if (typeof ts === 'number') return ts;
  if (typeof ts === 'string') {
    const parsed = new Date(ts).getTime();
    return Number.isNaN(parsed) ? Date.now() : parsed;
  }
  if (ts instanceof Date) return ts.getTime();
  if (
    typeof ts === 'object' &&
    'toMillis' in ts &&
    typeof (ts as { toMillis: () => number }).toMillis === 'function'
  ) {
    return (ts as { toMillis: () => number }).toMillis();
  }
  if (
    typeof ts === 'object' &&
    'seconds' in ts &&
    typeof (ts as { seconds: number }).seconds === 'number'
  ) {
    return (ts as { seconds: number }).seconds * 1000;
  }
  return Date.now();
}

function addBusinessDays(startMs: number, businessDays: number): Date {
  const date = new Date(startMs);
  let added = 0;
  while (added < businessDays) {
    date.setDate(date.getDate() + 1);
    const day = date.getDay();
    if (day !== 0 && day !== 6) {
      added++;
    }
  }
  return date;
}

function getEstimatedArrival(order: Order): { headline: string; detail: string } {
  if (order.status === 'Delivered' || order.status === 'Picked Up') {
    return {
      headline: order.status === 'Picked Up' ? 'Picked Up' : 'Delivered',
      detail: 'Thank you for shopping with House of Omotuns!',
    };
  }
  if (order.status === 'Cancelled') {
    return {
      headline: 'Cancelled',
      detail: 'This order was cancelled. Call +234 808 372 3275 for assistance.',
    };
  }
  if (order.paymentStatus === 'Payment Rejected') {
    return {
      headline: 'Payment Verification Issue',
      detail: 'Please reach out on WhatsApp (+234 802 666 4757) with your receipt.',
    };
  }
  if (order.deliveryMethod === 'Pick up in store' || order.deliveryMethod === 'Pickup') {
    return {
      headline:
        order.status === 'Ready for Pickup' || order.status === 'Shipped'
          ? 'Ready for Pickup Today'
          : 'Ready after Payment Verification',
      detail: `Pickup: ${STORE_ADDRESS} (Mon–Sat, 10am–5pm)`,
    };
  }

  const orderMs = getOrderTimestampMs(order.createdAt);
  const isLocalIfoSango =
    order.deliveryMethod === 'Ifo / Sango Delivery' || order.state === 'Ogun';
  const minDays = isLocalIfoSango ? 1 : 2;
  const maxDays = isLocalIfoSango ? 2 : 4;
  const startEta = addBusinessDays(orderMs, minDays);
  const endEta = addBusinessDays(orderMs, maxDays);
  const fmt = (d: Date) =>
    new Intl.DateTimeFormat('en-NG', {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
    }).format(d);

  if (order.status === 'Out for Delivery') {
    return {
      headline: 'Out for Delivery Today',
      detail: `Courier rider is on the way to ${order.city || order.state}. Please keep your phone reachable.`,
    };
  }

  if (order.status === 'Shipped') {
    return {
      headline: `Arriving by ${fmt(endEta)}`,
      detail: isLocalIfoSango
        ? 'Shipped — Ifo / Sango Delivery (1–2 business days).'
        : `Dispatched via Waybill to ${order.state} (${minDays}–${maxDays} business days).`,
    };
  }

  return {
    headline: `${fmt(startEta)} – ${fmt(endEta)}`,
    detail: isLocalIfoSango
      ? 'Estimated 1–2 business days (Ifo / Sango / Ogun Delivery)'
      : `Estimated 2–4 business days (Waybill to ${order.state})`,
  };
}

export const AccountView: React.FC<{ initialTab?: 'orders' | 'tracking' | 'wishlist' | 'profile' }> = ({
  initialTab = 'orders',
}) => {
  const {
    user,
    userProfile,
    isAdmin,
    orders,
    lastOrder,
    initialTrackingQuery,
    initialTrackingEmail,
    products,
    reviews,
    wishlistIds,
    signInWithGoogle,
    signInWithEmail,
    signUpWithEmail,
    resendVerificationEmail,
    logout,
    saveUserProfile,
    lookupOrderForTracking,
    sendOrderConfirmationEmail,
    submitReview,
    navigate,
    showToast,
  } = useStore();

  const [tab, setTab] = useState<'orders' | 'tracking' | 'wishlist' | 'profile'>(initialTab);
  const [trackingInput, setTrackingInput] = useState(
    initialTrackingQuery || lastOrder?.orderNumber || ''
  );
  const [trackingEmail, setTrackingEmail] = useState(
    initialTrackingEmail || lastOrder?.customerEmail || user?.email || ''
  );
  const [trackedQuery, setTrackedQuery] = useState(
    initialTrackingQuery || lastOrder?.orderNumber || ''
  );
  const [lookedUpOrder, setLookedUpOrder] = useState<Order | null>(
    initialTrackingQuery ? null : lastOrder || null
  );
  const [searchingOrder, setSearchingOrder] = useState(false);
  const [hasSearched, setHasSearched] = useState(Boolean(initialTrackingQuery || lastOrder));
  const autoSearchedRef = useRef(false);
  const [authMode, setAuthMode] = useState<'login' | 'signup'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [authError, setAuthError] = useState('');
  const [submittingAuth, setSubmittingAuth] = useState(false);

  const [profileName, setProfileName] = useState(userProfile?.displayName || '');
  const [phone, setPhone] = useState(userProfile?.phone || '');
  const [address, setAddress] = useState(userProfile?.defaultAddress || '');
  const [city, setCity] = useState(userProfile?.defaultCity || '');
  const [state, setState] = useState(userProfile?.defaultState || 'Ogun');

  const [reviewOrderId, setReviewOrderId] = useState<string | null>(null);
  const [reviewProductId, setReviewProductId] = useState<string>('');
  const [orderReviewRating, setOrderReviewRating] = useState<number>(5);
  const [orderReviewComment, setOrderReviewComment] = useState<string>('');
  const [submittingOrderReview, setSubmittingOrderReview] = useState<boolean>(false);
  const [resendingEmailForReview, setResendingEmailForReview] = useState<boolean>(false);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    if (user?.email && !trackingEmail) {
      setTrackingEmail(user.email);
    }
  }, [user?.email, trackingEmail]);

  useEffect(() => {
    if (initialTrackingQuery) return;
    const orderNum = lastOrder?.orderNumber;
    if (orderNum && !trackedQuery) {
      setTrackingInput(orderNum);
      setTrackedQuery(orderNum);
      setLookedUpOrder(lastOrder);
      setHasSearched(true);
      if (lastOrder?.customerEmail) {
        setTrackingEmail(lastOrder.customerEmail);
      }
    }
  }, [lastOrder, trackedQuery, initialTrackingQuery]);

  useEffect(() => {
    if (userProfile) {
      setProfileName(userProfile.displayName || '');
      setPhone(userProfile.phone || '');
      setAddress(userProfile.defaultAddress || '');
      setCity(userProfile.defaultCity || '');
      setState(userProfile.defaultState || 'Ogun');
    }
  }, [userProfile]);

  const sortedOrders = useMemo(() => {
    const map = new Map<string, Order>();
    orders.forEach((o) => {
      if (!isDeletedStuckOrder(o)) {
        map.set(o.id, o);
      }
    });
    if (
      lastOrder &&
      !isDeletedStuckOrder(lastOrder) &&
      (!user || lastOrder.userId === user.uid) &&
      !map.has(lastOrder.id)
    ) {
      map.set(lastOrder.id, lastOrder);
    }
    return Array.from(map.values()).sort(
      (a, b) => getOrderTimestampMs(b.createdAt) - getOrderTimestampMs(a.createdAt)
    );
  }, [orders, lastOrder, user]);

  const runTrackSearch = useCallback(
    async (code: string, emailStr: string) => {
      const trimmed = code.trim();
      if (!trimmed) {
        setTrackedQuery('');
        setLookedUpOrder(null);
        setHasSearched(false);
        return;
      }
      setTrackedQuery(trimmed);
      setHasSearched(true);
      setSearchingOrder(true);
      try {
        const found = await lookupOrderForTracking(trimmed, emailStr);
        setLookedUpOrder(found);
      } finally {
        setSearchingOrder(false);
      }
    },
    [lookupOrderForTracking]
  );

  useEffect(() => {
    if (initialTrackingQuery && !autoSearchedRef.current) {
      autoSearchedRef.current = true;
      setTab('tracking');
      void runTrackSearch(initialTrackingQuery, initialTrackingEmail);
    }
  }, [initialTrackingQuery, initialTrackingEmail, runTrackSearch]);

  const trackedOrder = useMemo(() => {
    if (!trackedQuery.trim()) return null;
    const fromMine = sortedOrders.find((o) => matchesOrderReferenceOrId(o, trackedQuery));
    if (fromMine) return fromMine;
    if (lookedUpOrder && matchesOrderReferenceOrId(lookedUpOrder, trackedQuery)) {
      return lookedUpOrder;
    }
    return null;
  }, [sortedOrders, lookedUpOrder, trackedQuery]);

  // Real-time customer tracking listener: reflects Admin status/payment changes immediately (even when logged out)
  useEffect(() => {
    if (tab !== 'tracking' || !trackedOrder) return;
    const emailForKey = (trackedOrder.customerEmail || trackingEmail || '').trim().toLowerCase();
    const unsubs: Array<() => void> = [];

    if (emailForKey && trackedOrder.orderNumber) {
      const key = makeTrackingLookupKey('ordnum', trackedOrder.orderNumber, emailForKey);
      const unsub = onSnapshot(
        doc(db, 'orderTracking', key),
        (snap) => {
          if (snap.exists()) {
            const data = snap.data() as Omit<Order, 'id'>;
            const normalizedPaymentStatus =
              (data.paymentStatus === 'Paid - Paystack' || data.paymentMethod === 'Paystack') &&
              data.paymentStatus !== 'Payment Rejected'
                ? 'Paid'
                : data.paymentStatus;
            setLookedUpOrder((prev) => ({
              ...(prev || trackedOrder),
              ...data,
              paymentStatus: normalizedPaymentStatus,
              id: prev?.id || trackedOrder.id,
            }));
          }
        },
        () => {
          // Silently ignore listener edge cases
        }
      );
      unsubs.push(unsub);
    }

    if (user && trackedOrder.id) {
      const unsubOrder = onSnapshot(
        doc(db, 'orders', trackedOrder.id),
        (snap) => {
          if (snap.exists()) {
            const data = snap.data() as Omit<Order, 'id'>;
            const normalizedPaymentStatus =
              (data.paymentStatus === 'Paid - Paystack' || data.paymentMethod === 'Paystack') &&
              data.paymentStatus !== 'Payment Rejected'
                ? 'Paid'
                : data.paymentStatus;
            const updated: Order = {
              id: snap.id,
              ...data,
              paymentStatus: normalizedPaymentStatus,
            };
            setLookedUpOrder(updated);
          }
        },
        () => {}
      );
      unsubs.push(unsubOrder);
    }

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [tab, trackedOrder?.id, trackedOrder?.orderNumber, trackedOrder?.customerEmail, trackingEmail, user]);

  const wishlistProducts = products.filter((p) => wishlistIds.includes(p.id));

  const handleEmailAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setSubmittingAuth(true);
    try {
      if (authMode === 'signup') {
        await signUpWithEmail(name, email, password);
      } else {
        await signInWithEmail(email, password);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Authentication error';
      if (msg.includes('operation-not-allowed')) {
        setAuthError(
          'Email/Password login is not enabled in Firebase Console yet. Enable it under Firebase Console > Authentication > Sign-in method, or use Google Sign-In above.'
        );
      } else {
        setAuthError(msg);
      }
    } finally {
      setSubmittingAuth(false);
    }
  };

  const renderPaymentBadgeClass = (paymentStatus: Order['paymentStatus']) => {
    if (paymentStatus === 'Awaiting Verification') {
      return 'bg-amber-100 text-amber-800 border-amber-300';
    }
    if (paymentStatus === 'Payment Rejected') {
      return 'bg-rose-100 text-rose-800 border-rose-300';
    }
    return 'bg-emerald-100 text-emerald-800 border-emerald-200';
  };

  const renderDeliveredReviewSection = (order: Order) => {
    const isDelivered = order.status === 'Delivered' || order.status === 'Picked Up';
    if (!isDelivered) return null;

    const getItemReview = (productId: string) =>
      reviews.find(
        (r) =>
          r.productId === productId &&
          r.status !== 'hidden' &&
          (user?.uid ? r.userId === user.uid : r.userId === order.userId)
      );

    const itemReviews = order.items.map((item) => ({
      item,
      existingReview: getItemReview(item.productId),
    }));
    const unreviewedItems = itemReviews.filter((entry) => !entry.existingReview);
    const isOpen = reviewOrderId === order.id;

    const openReviewComposer = (preferredProductId?: string) => {
      const targetId =
        preferredProductId ||
        unreviewedItems[0]?.item.productId ||
        order.items[0]?.productId ||
        '';
      setReviewOrderId(order.id);
      setReviewProductId(targetId);
      setOrderReviewRating(5);
      setOrderReviewComment('');
    };

    const handleSubmitOrderReview = async (e: React.FormEvent) => {
      e.preventDefault();
      if (!reviewProductId) return;
      const cleanComment = orderReviewComment.trim();
      if (cleanComment.length < 2) {
        showToast('Please write a short comment before submitting your review.', 'error');
        return;
      }
      setSubmittingOrderReview(true);
      try {
        await submitReview(reviewProductId, orderReviewRating, cleanComment);
        setReviewOrderId(null);
        setOrderReviewComment('');
        setOrderReviewRating(5);
      } finally {
        setSubmittingOrderReview(false);
      }
    };

    return (
      <div
        className="rounded-2xl bg-emerald-50/70 border border-emerald-200 p-4 space-y-3"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
            <div>
              <p className="text-xs sm:text-sm font-bold text-emerald-900">
                {order.status === 'Picked Up' ? 'Order Picked Up' : 'Order Delivered'} — Completed
              </p>
              <p className="text-[11px] text-emerald-700 mt-0.5">
                {unreviewedItems.length > 0
                  ? 'Optional: Share a star rating and review for the items in this order.'
                  : 'Thank you for sharing your review!'}
              </p>
            </div>
          </div>
          {!isOpen && order.items.length > 0 && (
            <button
              type="button"
              onClick={() => openReviewComposer()}
              className="min-h-[40px] px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 transition-colors inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
            >
              <Star className="w-3.5 h-3.5 fill-white" />
              <span>{unreviewedItems.length > 0 ? 'Leave Review' : 'Add Another Review'}</span>
            </button>
          )}
        </div>

        {/* Submitted Reviews shown on Order Details / Tracking page */}
        {itemReviews.some((entry) => Boolean(entry.existingReview)) && (
          <div className="space-y-2 pt-1">
            {itemReviews.map(({ item, existingReview }, idx) =>
              existingReview ? (
                <div
                  key={`${item.productId}-${existingReview.id}-${idx}`}
                  className="rounded-xl bg-white border border-emerald-200 p-3.5 space-y-1.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => navigate('product', { productId: item.productId })}
                      className="text-xs font-semibold text-zinc-900 hover:text-pink-600 text-left cursor-pointer"
                    >
                      {item.name}
                    </button>
                    <div className="flex items-center gap-1">
                      {[1, 2, 3, 4, 5].map((s) => (
                        <Star
                          key={s}
                          className={`w-3.5 h-3.5 ${
                            s <= existingReview.rating
                              ? 'fill-amber-400 text-amber-400'
                              : 'text-zinc-200'
                          }`}
                        />
                      ))}
                      <span className="ml-1 text-[11px] font-semibold text-zinc-700 tabular-nums">
                        {existingReview.rating}/5
                      </span>
                    </div>
                  </div>
                  <p className="text-xs text-zinc-700 leading-relaxed whitespace-pre-line">
                    {existingReview.comment}
                  </p>
                  {existingReview.adminReply && existingReview.adminReply.trim().length > 0 && (
                    <div className="rounded-lg bg-rose-50/70 border border-pink-100 p-2 text-[11px]">
                      <span className="font-semibold text-[#9A7210]">House of Omotuns: </span>
                      <span className="text-zinc-700">{existingReview.adminReply}</span>
                    </div>
                  )}
                  <div className="flex items-center justify-between text-[11px] text-zinc-400 pt-0.5">
                    <span>Reviewed {formatDateTime(existingReview.createdAt)}</span>
                    <button
                      type="button"
                      onClick={() => navigate('product', { productId: item.productId })}
                      className="font-semibold text-pink-600 hover:underline cursor-pointer"
                    >
                      View on Product Page
                    </button>
                  </div>
                </div>
              ) : null
            )}
          </div>
        )}

        {/* Inline Review Form */}
        {isOpen && (
          <div className="rounded-2xl bg-white border border-emerald-200 p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h4 className="text-xs sm:text-sm font-semibold text-zinc-900">
                Leave an Optional Review
              </h4>
              <button
                type="button"
                onClick={() => setReviewOrderId(null)}
                className="text-xs text-zinc-500 hover:text-zinc-900 cursor-pointer"
              >
                Close
              </button>
            </div>

            {!user ? (
              <div className="text-xs text-zinc-600 space-y-2.5">
                <p>
                  Sign in with your verified account so your review can be published to the product page.
                </p>
                <button
                  type="button"
                  onClick={() => navigate('account')}
                  className="px-4 py-2 rounded-xl bg-pink-500 text-white text-xs font-semibold hover:bg-pink-600 cursor-pointer"
                >
                  Sign In to Submit Review
                </button>
              </div>
            ) : !user.emailVerified ? (
              <div className="text-xs text-zinc-700 space-y-2.5">
                <p>Please verify your email ({user.email}) to publish your review.</p>
                <button
                  type="button"
                  disabled={resendingEmailForReview}
                  onClick={async () => {
                    setResendingEmailForReview(true);
                    try {
                      await resendVerificationEmail();
                    } finally {
                      setResendingEmailForReview(false);
                    }
                  }}
                  className="px-4 py-2 rounded-xl bg-pink-500 text-white text-xs font-semibold hover:bg-pink-600 cursor-pointer disabled:opacity-50"
                >
                  {resendingEmailForReview ? 'Sending...' : 'Resend Verification Email'}
                </button>
              </div>
            ) : (
              <form onSubmit={handleSubmitOrderReview} className="space-y-3">
                {order.items.length > 1 && (
                  <div>
                    <label className="block text-[11px] font-medium text-zinc-600 mb-1">
                      Select Product to Review
                    </label>
                    <select
                      value={reviewProductId}
                      onChange={(e) => setReviewProductId(e.target.value)}
                      className="w-full min-h-[40px] px-3 rounded-xl border border-pink-200 text-xs font-medium bg-white"
                    >
                      {order.items.map((item, idx) => (
                        <option key={`${item.productId}-${idx}`} value={item.productId}>
                          {item.name} ({item.color}, {item.size})
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div>
                  <label className="block text-[11px] font-medium text-zinc-600 mb-1">
                    Star Rating
                  </label>
                  <div className="flex items-center gap-1">
                    {[1, 2, 3, 4, 5].map((star) => (
                      <button
                        key={star}
                        type="button"
                        onClick={() => setOrderReviewRating(star)}
                        className="min-h-[38px] min-w-[34px] flex items-center justify-center cursor-pointer"
                        aria-label={`Rate ${star} stars`}
                      >
                        <Star
                          className={`w-5 h-5 ${
                            star <= orderReviewRating
                              ? 'fill-amber-400 text-amber-400'
                              : 'text-zinc-300'
                          }`}
                        />
                      </button>
                    ))}
                    <span className="ml-2 text-xs font-semibold text-amber-700">
                      {orderReviewRating}/5
                    </span>
                  </div>
                </div>

                <div>
                  <textarea
                    value={orderReviewComment}
                    onChange={(e) => setOrderReviewComment(e.target.value)}
                    rows={3}
                    required
                    minLength={2}
                    maxLength={1000}
                    placeholder="Share what you liked about the quality, fit, or delivery..."
                    className="w-full rounded-xl border border-pink-200 bg-white p-3 text-xs sm:text-sm text-zinc-900 focus:outline-none focus:border-pink-500"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="submit"
                    disabled={submittingOrderReview || orderReviewComment.trim().length < 2}
                    className="min-h-[40px] px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 transition-colors cursor-pointer disabled:opacity-50"
                  >
                    {submittingOrderReview ? 'Submitting...' : 'Submit Review'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setReviewOrderId(null)}
                    className="min-h-[40px] px-4 py-2 rounded-xl border border-zinc-200 text-xs font-semibold text-zinc-600 hover:bg-zinc-50 cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              </form>
            )}
          </div>
        )}
      </div>
    );
  };

  const renderTrackingSection = () => (
    <div className="space-y-6">
      <div className="bg-white rounded-3xl border border-[#D4AF37]/35 p-5 sm:p-7 shadow-sm space-y-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-[#9A7210]">
            Live Order &amp; Payment Lookup
          </p>
          <h2 className="font-display text-xl sm:text-2xl font-semibold text-[#0A0A0A] mt-0.5">
            Track Your Order
          </h2>
          <p className="text-xs sm:text-sm text-zinc-500 mt-1">
            Enter your Order ID (e.g.{' '}
            <span className="font-mono font-semibold text-zinc-700">HOO-2026-1234</span>) along with
            your checkout email — no login required.
          </p>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void runTrackSearch(trackingInput, trackingEmail);
          }}
          className="grid grid-cols-1 md:grid-cols-[1.2fr_1fr_auto] gap-3"
        >
          <div className="relative">
            <Search className="w-4 h-4 text-[#9A7210] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              required
              value={trackingInput}
              onChange={(e) => setTrackingInput(e.target.value)}
              placeholder="Order ID (e.g. HOO-2026-1234)"
              aria-label="Order ID"
              className="w-full h-12 pl-10 pr-4 rounded-xl border border-pink-200 text-sm font-mono text-[#0A0A0A] focus:outline-none focus:border-[#EC4899]"
            />
          </div>
          <div className="relative">
            <Mail className="w-4 h-4 text-[#9A7210] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="email"
              required={!user && !isAdmin}
              value={trackingEmail}
              onChange={(e) => setTrackingEmail(e.target.value)}
              placeholder={user ? 'Checkout email (optional)' : 'Email used at checkout'}
              aria-label="Checkout Email Address"
              className="w-full h-12 pl-10 pr-4 rounded-xl border border-pink-200 text-sm text-[#0A0A0A] focus:outline-none focus:border-[#EC4899]"
            />
          </div>
          <button
            type="submit"
            disabled={searchingOrder}
            className="h-12 px-6 rounded-xl bg-[#EC4899] text-white text-sm font-semibold hover:bg-[#D4AF37] hover:text-[#0A0A0A] transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
          >
            {searchingOrder ? 'Searching...' : 'Track Order'}
          </button>
        </form>

        {sortedOrders.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <span className="text-xs text-zinc-500">Quick select:</span>
            {sortedOrders.slice(0, 5).map((o) => (
              <button
                key={o.id}
                type="button"
                onClick={() => {
                  const code = o.orderNumber;
                  setTrackingInput(code);
                  setTrackingEmail(o.customerEmail || user?.email || '');
                  void runTrackSearch(code, o.customerEmail || user?.email || '');
                }}
                className={`px-3 py-1 rounded-lg text-xs font-mono font-semibold border transition-colors cursor-pointer ${
                  trackedOrder?.id === o.id
                    ? 'bg-[#0A0A0A] text-[#D4AF37] border-[#D4AF37]'
                    : 'bg-[#FFF1F2] text-[#0A0A0A] border-pink-200 hover:border-[#D4AF37]'
                }`}
              >
                {o.orderNumber}
                {o.paymentStatus === 'Awaiting Verification' ? ' (Verifying)' : ''}
              </button>
            ))}
          </div>
        )}
      </div>

      {searchingOrder && (
        <div className="rounded-3xl bg-white border border-pink-100 p-8 text-center text-sm text-zinc-500">
          Checking House of Omotuns order records...
        </div>
      )}

      {!searchingOrder && hasSearched && trackedQuery.trim() && !trackedOrder && (
        <div className="rounded-3xl bg-[#FFF1F2] border border-pink-200 p-8 text-center space-y-4">
          <Package className="w-8 h-8 text-[#EC4899] mx-auto" />
          <h3 className="font-display text-lg sm:text-xl font-semibold text-[#0A0A0A]">
            Order not found. Please check your Order ID and checkout email and try again.
          </h3>
          <p className="text-xs sm:text-sm text-zinc-600 max-w-md mx-auto">
            Make sure your Order ID (e.g. <span className="font-mono">HOO-2026-1234</span>) and
            checkout email match your order confirmation.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
            <a
              href="https://wa.me/2348026664757"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 text-white text-xs sm:text-sm font-semibold hover:bg-emerald-700 transition-colors"
            >
              <MessageCircle className="w-4 h-4" />
              <span>Contact Us on WhatsApp</span>
            </a>
            <a
              href="tel:+2348083723275"
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-white border border-pink-200 text-xs font-semibold text-[#EC4899] hover:bg-rose-50"
            >
              <Phone className="w-3.5 h-3.5" />
              <span>Call +234 808 372 3275</span>
            </a>
            <a
              href="mailto:houseofomotuns@gmail.com"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-700 hover:underline px-2"
            >
              <Mail className="w-3.5 h-3.5" />
              <span>houseofomotuns@gmail.com</span>
            </a>
          </div>
        </div>
      )}

      {trackedOrder && (() => {
        const timelineSteps = getTimelineSteps(trackedOrder);
        const eta = getEstimatedArrival(trackedOrder);
        const isAwaitingVerification = trackedOrder.paymentStatus === 'Awaiting Verification';
        const isRejected = trackedOrder.paymentStatus === 'Payment Rejected';
        const isPdfReceipt = Boolean(
          trackedOrder.receiptImage?.startsWith('data:application/pdf')
        );

        return (
          <div className="bg-white rounded-3xl border border-pink-100 p-5 sm:p-7 space-y-6 shadow-sm">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-pink-100">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-widest text-[#9A7210]">
                  Tracking Result · Live Sync
                </p>
                <div className="flex items-center gap-2.5 mt-1 flex-wrap">
                  <span className="font-mono text-lg font-bold text-[#0A0A0A]">
                    {trackedOrder.orderNumber}
                  </span>
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-xs font-semibold border ${
                      trackedOrder.status === 'Delivered' || trackedOrder.status === 'Picked Up'
                        ? 'bg-emerald-100 text-emerald-800 border-emerald-200'
                        : 'bg-[#FFF1F2] text-[#EC4899] border-pink-200'
                    }`}
                  >
                    {trackedOrder.status}
                  </span>
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-xs font-semibold border ${renderPaymentBadgeClass(
                      trackedOrder.paymentStatus
                    )}`}
                  >
                    {trackedOrder.paymentStatus}
                  </span>
                </div>
                <p className="text-xs text-zinc-500 mt-1">
                  Placed {formatDateTime(trackedOrder.createdAt)} · Bank Transfer
                  {trackedOrder.paidAt ? ` · Verified ${formatDateTime(trackedOrder.paidAt)}` : ''}
                </p>
              </div>
              <div className="flex sm:flex-col items-center sm:items-end justify-between gap-2">
                <div className="text-left sm:text-right">
                  <p className="text-xs text-zinc-500">Order Total</p>
                  <p className="text-xl font-bold text-[#9A7210] tabular-nums">
                    {formatNaira(trackedOrder.total)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    void sendOrderConfirmationEmail(trackedOrder, { copyAndOpenMail: true })
                  }
                  className="px-3 py-1.5 rounded-lg border border-pink-200 bg-rose-50/70 text-[11px] font-semibold text-zinc-800 hover:border-[#EC4899] inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Mail className="w-3.5 h-3.5 text-[#EC4899]" />
                  <span>Email Summary</span>
                </button>
              </div>
            </div>

            {isAwaitingVerification && (
              <div className="rounded-2xl bg-amber-50 border border-amber-300 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs text-amber-900">
                <div className="space-y-1">
                  <p className="font-bold text-amber-950 flex items-center gap-1.5">
                    <Clock className="w-4 h-4 text-amber-600 shrink-0" />
                    <span>1. Awaiting Verification</span>
                  </p>
                  <p>
                    Your receipt is received. Admin is verifying your payment. Processing will start after Admin confirms.
                  </p>
                </div>
                {trackedOrder.receiptImage && (
                  <div className="shrink-0">
                    {isPdfReceipt ? (
                      <div className="px-3 py-2 rounded-xl bg-white border border-amber-300 inline-flex items-center gap-1.5 text-amber-900 font-semibold">
                        <FileText className="w-4 h-4" />
                        <span>PDF Receipt Attached</span>
                      </div>
                    ) : (
                      <img
                        src={trackedOrder.receiptImage}
                        alt="Uploaded payment receipt"
                        className="w-16 h-16 rounded-xl object-cover border border-amber-300 bg-white"
                      />
                    )}
                  </div>
                )}
              </div>
            )}

            {isRejected && (
              <div className="rounded-2xl bg-rose-50 border border-rose-300 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-rose-900">
                <div className="space-y-1">
                  <p className="font-bold text-rose-950 flex items-center gap-1.5">
                    <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                    <span>Payment Verification Issue</span>
                  </p>
                  <p>Payment could not be verified. Please contact us on WhatsApp.</p>
                  {trackedOrder.paymentRejectionReason && (
                    <p className="text-[11px] font-medium text-rose-700">
                      Note: {trackedOrder.paymentRejectionReason}
                    </p>
                  )}
                </div>
                <a
                  href={`https://wa.me/2348026664757?text=${encodeURIComponent(
                    `Hello House of Omotuns, I need help verifying payment for Order ${trackedOrder.orderNumber}.`
                  )}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-4 py-2.5 rounded-xl bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700 transition-colors inline-flex items-center justify-center gap-1.5 shrink-0"
                >
                  <MessageCircle className="w-4 h-4" />
                  <span>Contact Us on WhatsApp</span>
                </a>
              </div>
            )}

            {/* Estimated Arrival Highlight */}
            <div className="grid sm:grid-cols-2 gap-4">
              <div className="rounded-2xl bg-[#FFF1F2] border border-[#D4AF37]/35 p-4 flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#0A0A0A] text-[#D4AF37] flex items-center justify-center shrink-0">
                  <Clock className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[#9A7210]">
                    Estimated Delivery / Pickup
                  </p>
                  <p className="text-base font-bold text-[#0A0A0A] mt-0.5">{eta.headline}</p>
                  <p className="text-xs text-zinc-600 mt-0.5">{eta.detail}</p>
                </div>
              </div>

              <div className="rounded-2xl bg-rose-50/50 border border-pink-100 p-4 flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#EC4899] text-white flex items-center justify-center shrink-0">
                  <MapPin className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[#EC4899]">
                    Delivery Details ({trackedOrder.deliveryMethod})
                  </p>
                  <p className="text-sm font-semibold text-[#0A0A0A] mt-0.5">
                    {trackedOrder.customerName} · {trackedOrder.customerPhone}
                  </p>
                  <p className="text-xs text-zinc-600 mt-0.5">
                    {trackedOrder.address}
                    {trackedOrder.city ? `, ${trackedOrder.city}` : ''}
                    {trackedOrder.state ? `, ${trackedOrder.state}` : ''}
                  </p>
                  {trackedOrder.recipientIsMe === false && trackedOrder.recipientName && (
                    <p className="text-[11px] text-zinc-600 mt-1">
                      Recipient: {trackedOrder.recipientName}
                      {trackedOrder.recipientPhone ? ` (${trackedOrder.recipientPhone})` : ''}
                    </p>
                  )}
                  {trackedOrder.orderNote && (
                    <p className="text-[11px] text-zinc-500 mt-1">
                      Note: {trackedOrder.orderNote}
                    </p>
                  )}
                </div>
              </div>
            </div>

            {/* 6-Step Visual Timeline */}
            {trackedOrder.status === 'Cancelled' ? (
              <div className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 text-xs font-medium text-rose-700">
                This order was cancelled. Call +234 808 372 3275 or WhatsApp +234 802 666 4757 if you need help.
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 pt-1">
                {timelineSteps.map((step, idx) => (
                  <div
                    key={step.key}
                    className={`rounded-2xl p-2.5 flex flex-col items-center text-center border transition-colors ${
                      step.locked
                        ? 'bg-zinc-100/80 border-zinc-200 opacity-75'
                        : step.done
                        ? 'bg-emerald-50 border-emerald-300'
                        : step.active
                        ? 'bg-amber-50 border-amber-400 ring-1 ring-amber-300'
                        : 'bg-rose-50/30 border-pink-100'
                    }`}
                  >
                    <div
                      className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold mb-1.5 ${
                        step.locked
                          ? 'bg-zinc-200 text-zinc-500'
                          : step.done
                          ? 'bg-emerald-600 text-white'
                          : step.active
                          ? 'bg-amber-500 text-white shadow-sm'
                          : 'bg-white text-zinc-400 border border-pink-100'
                      }`}
                    >
                      {step.locked ? (
                        <Lock className="w-3.5 h-3.5" />
                      ) : step.done ? (
                        <CheckCircle2 className="w-4 h-4" />
                      ) : (
                        idx + 1
                      )}
                    </div>
                    <span
                      className={`text-[11px] leading-tight ${
                        step.locked
                          ? 'text-zinc-500 font-medium'
                          : step.done
                          ? 'text-emerald-900 font-semibold'
                          : step.active
                          ? 'text-[#0A0A0A] font-bold'
                          : 'text-zinc-400 font-medium'
                      }`}
                    >
                      {step.label}
                    </span>
                    {step.sublabel && (
                      <span
                        className={`mt-1 text-[9px] font-semibold leading-tight ${
                          step.locked ? 'text-zinc-400' : 'text-amber-700'
                        }`}
                      >
                        {step.sublabel}
                      </span>
                    )}
                    {step.done && step.key === 'delivered' && (
                      <span className="mt-1 text-[9px] font-bold uppercase tracking-wider text-emerald-700">
                        Completed
                      </span>
                    )}
                    {step.active && !step.done && !step.sublabel && (
                      <span className="mt-1 text-[9px] font-bold uppercase tracking-wider text-[#9A7210]">
                        Current
                      </span>
                    )}
                  </div>
                ))}
              </div>
            )}

            {renderDeliveredReviewSection(trackedOrder)}

            {/* Itemized Summary + Fee Breakdown */}
            <div className="space-y-2.5 pt-2 border-t border-pink-100">
              <p className="text-xs font-semibold text-zinc-700">
                Items in Order ({trackedOrder.items.length})
              </p>
              {trackedOrder.items.map((item, idx) => (
                <div key={`${item.productId}-${idx}`} className="flex items-center gap-3 text-sm">
                  <img
                    src={item.image || BRAND_LOGO_URL}
                    alt={item.name}
                    referrerPolicy="no-referrer"
                    onError={(e) => {
                      e.currentTarget.src = BRAND_LOGO_URL;
                    }}
                    className="w-12 h-12 rounded-xl object-cover bg-rose-50 shrink-0"
                  />
                  <div className="flex-1 min-w-0">
                    <p className="font-medium text-zinc-900 truncate">{item.name}</p>
                    <p className="text-xs text-zinc-500">
                      {item.size} · {item.color} × {item.quantity}
                    </p>
                  </div>
                  <span className="font-semibold text-[#9A7210] tabular-nums">
                    {formatNaira(item.price * item.quantity)}
                  </span>
                </div>
              ))}

              <div className="pt-3 border-t border-pink-100 space-y-1 text-xs tabular-nums">
                <div className="flex justify-between text-zinc-600">
                  <span>Subtotal</span>
                  <span>{formatNaira(trackedOrder.subtotal)}</span>
                </div>
                <div className="flex justify-between text-zinc-600">
                  <span>Delivery Fee</span>
                  <span>
                    {trackedOrder.deliveryFee === 0 ? 'Free' : formatNaira(trackedOrder.deliveryFee)}
                  </span>
                </div>
                {Boolean(trackedOrder.waybillFee) && (
                  <div className="flex justify-between text-zinc-600">
                    <span>Waybill / Dispatch Fee</span>
                    <span>{formatNaira(trackedOrder.waybillFee || 0)}</span>
                  </div>
                )}
                <div className="flex justify-between font-bold text-sm text-zinc-950 pt-1">
                  <span>Total</span>
                  <span className="text-[#9A7210]">{formatNaira(trackedOrder.total)}</span>
                </div>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );

  // --- GUEST ORDER TRACKING VIEW (NO LOGIN REQUIRED) ---
  if (tab === 'tracking' && !user) {
    return (
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8 pb-24">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
          <div>
            <h1 className="font-display text-2xl sm:text-3xl font-semibold text-zinc-950">
              Track Your Order
            </h1>
            <p className="text-xs sm:text-sm text-zinc-500 mt-1">
              Look up any order with your Order ID and checkout email — no sign-in needed.
            </p>
          </div>
          <button
            type="button"
            onClick={() => navigate('account')}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-pink-200 bg-white text-xs font-semibold text-zinc-700 hover:bg-rose-50 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Sign In / My Account</span>
          </button>
        </div>
        {renderTrackingSection()}
      </div>
    );
  }

  // --- WISHLIST VIEW WHEN GUEST ---
  if (tab === 'wishlist' && !user) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 pb-24">
        <div className="flex items-center justify-between mb-6">
          <div>
            <h1 className="font-display text-2xl sm:text-3xl font-semibold text-zinc-950">
              My Wishlist
            </h1>
            <p className="text-xs sm:text-sm text-zinc-500 mt-1">
              {wishlistProducts.length} saved {wishlistProducts.length === 1 ? 'item' : 'items'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => navigate('account')}
            className="px-4 py-2 rounded-xl bg-pink-500 text-white text-xs font-semibold hover:bg-pink-600 cursor-pointer"
          >
            Sign In to Sync
          </button>
        </div>

        {wishlistProducts.length === 0 ? (
          <div className="py-16 text-center rounded-3xl bg-rose-50/40 border border-pink-100">
            <Heart className="w-8 h-8 text-pink-400 mx-auto mb-3" />
            <p className="text-sm text-zinc-600">No items saved to your wishlist yet.</p>
            <button
              type="button"
              onClick={() => navigate('shop')}
              className="mt-4 px-5 py-2.5 rounded-xl bg-pink-500 text-white text-xs font-semibold cursor-pointer"
            >
              Browse Boutique
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {wishlistProducts.map((p) => (
              <ProductCard key={p.id} product={p} />
            ))}
          </div>
        )}
      </div>
    );
  }

  // --- SIGN IN / SIGN UP VIEW ---
  if (!user) {
    return (
      <div className="max-w-md mx-auto px-4 py-12 pb-24">
        <div className="bg-white rounded-3xl border border-pink-100 p-6 sm:p-8 shadow-sm">
          <div className="text-center mb-6">
            <img
              src={BRAND_LOGO_URL}
              alt="House of Omotuns Logo"
              referrerPolicy="no-referrer"
              className="w-[100px] h-[100px] rounded-full object-contain bg-[#0A0A0A] ring-2 ring-[#D4AF37] mx-auto mb-4 shadow-md"
            />
            <h1 className="font-display text-2xl font-semibold text-[#0A0A0A]">
              {authMode === 'login' ? 'Welcome Back' : 'Create Your Account'}
            </h1>
            <p className="text-xs text-zinc-500 mt-1">
              Sign in to track orders, save addresses, and sync your wishlist.
            </p>
          </div>

          <button
            type="button"
            onClick={() => void signInWithGoogle()}
            className="w-full h-12 rounded-xl bg-zinc-950 text-white text-sm font-semibold hover:bg-pink-600 transition-colors flex items-center justify-center gap-2 cursor-pointer"
          >
            <span>Continue with Google</span>
          </button>

          <div className="my-5 flex items-center gap-3">
            <div className="h-px flex-1 bg-pink-100" />
            <span className="text-xs text-zinc-400">or with email</span>
            <div className="h-px flex-1 bg-pink-100" />
          </div>

          <form onSubmit={handleEmailAuth} className="space-y-3.5">
            {authMode === 'signup' && (
              <div>
                <label className="block text-xs font-medium text-zinc-700 mb-1">Full Name</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Your name"
                  className="w-full h-11 px-3.5 rounded-xl border border-pink-200 text-sm focus:outline-none focus:border-pink-500"
                />
              </div>
            )}
            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">Email Address</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full h-11 px-3.5 rounded-xl border border-pink-200 text-sm focus:outline-none focus:border-pink-500"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">Password</label>
              <input
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="At least 6 characters"
                className="w-full h-11 px-3.5 rounded-xl border border-pink-200 text-sm focus:outline-none focus:border-pink-500"
              />
            </div>

            {authError && (
              <div className="rounded-xl bg-rose-50 border border-rose-200 p-3 text-xs text-rose-700">
                {authError}
              </div>
            )}

            <button
              type="submit"
              disabled={submittingAuth}
              className="w-full h-11 rounded-xl bg-pink-500 text-white text-sm font-semibold hover:bg-pink-600 transition-colors cursor-pointer disabled:opacity-50"
            >
              {submittingAuth
                ? 'Please wait...'
                : authMode === 'login'
                ? 'Sign In'
                : 'Create Account'}
            </button>
          </form>

          <p className="mt-5 text-center text-xs text-zinc-500">
            {authMode === 'login' ? 'New to House of Omotuns?' : 'Already have an account?'}{' '}
            <button
              type="button"
              onClick={() => {
                setAuthMode(authMode === 'login' ? 'signup' : 'login');
                setAuthError('');
              }}
              className="font-semibold text-pink-600 hover:underline cursor-pointer"
            >
              {authMode === 'login' ? 'Sign Up' : 'Sign In'}
            </button>
          </p>

          <div className="mt-5 pt-5 border-t border-pink-100">
            <button
              type="button"
              onClick={() => navigate('tracking')}
              className="w-full h-11 rounded-xl border border-[#D4AF37]/50 bg-[#FFF1F2]/60 text-xs font-semibold text-[#0A0A0A] hover:border-[#D4AF37] inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <Truck className="w-4 h-4 text-[#9A7210]" />
              <span>Track an Order Without Signing In</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  // --- VERIFY EMAIL NOTICE ---
  if (!user.emailVerified) {
    return (
      <div className="max-w-md mx-auto px-4 py-12 pb-24">
        <div className="bg-white rounded-3xl border border-pink-100 p-6 sm:p-8 text-center space-y-4">
          <h1 className="font-display text-2xl font-semibold text-zinc-900">Verify Your Email</h1>
          <p className="text-sm text-zinc-600">
            We sent a verification link to <strong>{user.email}</strong>. Click the link in your inbox and refresh to unlock orders and wishlist sync.
          </p>
          <div className="flex flex-col gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => void resendVerificationEmail()}
              className="h-11 rounded-xl bg-pink-500 text-white text-sm font-semibold hover:bg-pink-600 cursor-pointer"
            >
              Resend Verification Email
            </button>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="h-11 rounded-xl bg-zinc-950 text-white text-sm font-semibold cursor-pointer"
            >
              I Have Verified — Refresh
            </button>
            <button
              type="button"
              onClick={() => void logout()}
              className="h-11 rounded-xl border border-zinc-200 text-sm text-zinc-600 cursor-pointer"
            >
              Sign Out
            </button>
          </div>
        </div>
      </div>
    );
  }

  // --- SIGNED-IN ACCOUNT DASHBOARD ---
  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 pb-24">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-pink-100">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="font-display text-2xl sm:text-3xl font-semibold text-zinc-950">
              Hello, {userProfile?.displayName || user.displayName || 'Shopper'}
            </h1>
            {isAdmin && (
              <span className="px-2.5 py-0.5 rounded-full bg-[#0A0A0A] text-[#D4AF37] border border-[#D4AF37]/50 text-[10px] font-bold uppercase tracking-wider">
                Super Admin
              </span>
            )}
          </div>
          <p className="text-xs sm:text-sm text-zinc-500 mt-0.5">{user.email}</p>
        </div>
        <div className="flex items-center gap-2.5">
          {isAdmin && (
            <button
              type="button"
              onClick={() => navigate('admin')}
              className="px-4 py-2.5 rounded-xl bg-zinc-950 text-white text-xs font-semibold hover:bg-pink-600 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <ShieldCheck className="w-4 h-4 text-amber-400" />
              <span>Admin Dashboard</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => void logout()}
            className="px-4 py-2.5 rounded-xl border border-pink-200 text-xs font-semibold text-zinc-700 hover:bg-rose-50 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            <span>Sign Out</span>
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-2 mt-6 mb-8 overflow-x-auto pb-1">
        {(
          [
            { id: 'orders', label: `My Orders (${sortedOrders.length})`, icon: Package },
            { id: 'tracking', label: 'Order Tracking', icon: Truck },
            { id: 'wishlist', label: `Wishlist (${wishlistProducts.length})`, icon: Heart },
            { id: 'profile', label: 'Profile & Address', icon: UserIcon },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold inline-flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                active
                  ? 'bg-pink-500 text-white'
                  : 'bg-rose-50/70 text-zinc-700 hover:bg-pink-100/70'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      {/* Order Tracking by Order ID + Email */}
      {tab === 'tracking' && renderTrackingSection()}

      {/* Orders & Timeline */}
      {tab === 'orders' && (
        <div className="space-y-5">
          {sortedOrders.length === 0 ? (
            <div className="rounded-3xl bg-rose-50/40 border border-pink-100 p-12 text-center">
              <Truck className="w-8 h-8 text-pink-400 mx-auto mb-3" />
              <h2 className="font-display text-xl font-semibold text-zinc-900">No orders yet</h2>
              <p className="text-sm text-zinc-500 mt-1">
                When you place an order, you can track every step from Ordered to Delivered here.
              </p>
              <button
                type="button"
                onClick={() => navigate('shop')}
                className="mt-5 px-5 py-2.5 rounded-xl bg-pink-500 text-white text-xs font-semibold cursor-pointer"
              >
                Start Shopping
              </button>
            </div>
          ) : (
            sortedOrders.map((order) => {
              const timelineSteps = getTimelineSteps(order);
              const eta = getEstimatedArrival(order);
              const openTrackDetails = () => {
                const code = order.orderNumber;
                setTrackingInput(code);
                setTrackingEmail(order.customerEmail || user?.email || '');
                setTab('tracking');
                void runTrackSearch(code, order.customerEmail || user?.email || '');
              };
              return (
                <div
                  key={order.id}
                  role="button"
                  tabIndex={0}
                  onClick={openTrackDetails}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      openTrackDetails();
                    }
                  }}
                  className="bg-white rounded-3xl border border-pink-100 hover:border-[#D4AF37]/60 transition-colors p-5 sm:p-6 space-y-5 cursor-pointer"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-pink-100">
                    <div>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-500">
                        <span className="font-mono font-bold text-zinc-950">{order.orderNumber}</span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[11px] font-semibold border ${renderPaymentBadgeClass(
                            order.paymentStatus
                          )}`}
                        >
                          {order.paymentStatus}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{formatDateTime(order.createdAt)}</span>
                      </div>
                      <p className="text-xs text-zinc-500 mt-1">
                        Bank Transfer
                        {order.paidAt ? ` · Verified ${formatDateTime(order.paidAt)}` : ''} ·{' '}
                        {order.deliveryMethod}
                      </p>
                      <p className="text-xs font-medium text-[#9A7210] mt-1">
                        Est. Arrival: {eta.headline}
                      </p>
                    </div>
                    <div className="flex flex-wrap sm:flex-col items-center sm:items-end justify-between gap-2">
                      <div className="text-left sm:text-right">
                        <span className="text-base font-bold text-zinc-950 tabular-nums">
                          {formatNaira(order.total)}
                        </span>
                        <p
                          className={`text-xs font-semibold ${
                            order.status === 'Delivered' || order.status === 'Picked Up'
                              ? 'text-emerald-700'
                              : 'text-pink-600'
                          }`}
                        >
                          {order.status}
                        </p>
                      </div>
                      <div
                        className="flex items-center gap-2"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          onClick={openTrackDetails}
                          className="px-3 py-1.5 rounded-lg bg-[#FFF1F2] border border-pink-200 text-xs font-semibold text-[#EC4899] hover:bg-[#EC4899] hover:text-white transition-colors cursor-pointer"
                        >
                          Track Order
                        </button>
                      </div>
                    </div>
                  </div>

                  {order.paymentStatus === 'Awaiting Verification' && (
                    <div className="rounded-xl bg-amber-50 border border-amber-200 px-3.5 py-2.5 text-xs text-amber-900">
                      Your receipt is received. Admin is verifying your payment. Processing will start after Admin confirms.
                    </div>
                  )}

                  {order.paymentStatus === 'Payment Rejected' && (
                    <div className="rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-xs text-rose-800 flex flex-wrap items-center justify-between gap-2">
                      <span>
                        Payment could not be verified. Please contact us on WhatsApp.
                        {order.paymentRejectionReason ? ` (${order.paymentRejectionReason})` : ''}
                      </span>
                      <a
                        href={`https://wa.me/2348026664757?text=${encodeURIComponent(
                          `Hello House of Omotuns, I need help with payment verification for Order ${order.orderNumber}.`
                        )}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={(e) => e.stopPropagation()}
                        className="font-bold underline text-emerald-700"
                      >
                        WhatsApp Support
                      </a>
                    </div>
                  )}

                  {/* 6-Step Visual Timeline */}
                  {order.status === 'Cancelled' ? (
                    <div className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 text-xs font-medium text-rose-700">
                      This order was cancelled. Call +234 808 372 3275 if you need help.
                    </div>
                  ) : (
                    <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 pt-1">
                      {timelineSteps.map((step, idx) => (
                        <div key={step.key} className="flex flex-col items-center text-center">
                          <div
                            className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold mb-1 ${
                              step.locked
                                ? 'bg-zinc-200 text-zinc-500'
                                : step.done
                                ? 'bg-emerald-600 text-white'
                                : step.active
                                ? 'bg-amber-500 text-white ring-2 ring-amber-300'
                                : 'bg-rose-50 text-zinc-400 border border-pink-100'
                            }`}
                          >
                            {step.locked ? (
                              <Lock className="w-3 h-3" />
                            ) : step.done ? (
                              <CheckCircle2 className="w-3.5 h-3.5" />
                            ) : (
                              idx + 1
                            )}
                          </div>
                          <span
                            className={`text-[10px] leading-tight ${
                              step.locked
                                ? 'text-zinc-400 font-medium'
                                : step.done
                                ? 'text-emerald-900 font-semibold'
                                : step.active
                                ? 'text-zinc-900 font-semibold'
                                : 'text-zinc-400 font-medium'
                            }`}
                          >
                            {step.label}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}

                  {renderDeliveredReviewSection(order)}

                  {/* Line Items */}
                  <div className="space-y-2.5 pt-2">
                    {order.items.map((item, idx) => (
                      <div key={`${item.productId}-${idx}`} className="flex items-center gap-3 text-sm">
                        <img
                          src={item.image || BRAND_LOGO_URL}
                          alt={item.name}
                          referrerPolicy="no-referrer"
                          onError={(e) => {
                            e.currentTarget.src = BRAND_LOGO_URL;
                          }}
                          className="w-12 h-12 rounded-xl object-cover bg-rose-50 shrink-0"
                        />
                        <div className="flex-1 min-w-0">
                          <p className="font-medium text-zinc-900 truncate">{item.name}</p>
                          <p className="text-xs text-zinc-500">
                            {item.size} · {item.color} × {item.quantity}
                          </p>
                        </div>
                        <span className="font-semibold text-zinc-900 tabular-nums">
                          {formatNaira(item.price * item.quantity)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* Wishlist */}
      {tab === 'wishlist' && (
        <div>
          {wishlistProducts.length === 0 ? (
            <div className="rounded-3xl bg-rose-50/40 border border-pink-100 p-12 text-center">
              <Heart className="w-8 h-8 text-pink-400 mx-auto mb-3" />
              <p className="text-sm text-zinc-600">Your wishlist is empty.</p>
              <button
                type="button"
                onClick={() => navigate('shop')}
                className="mt-4 px-5 py-2.5 rounded-xl bg-pink-500 text-white text-xs font-semibold cursor-pointer"
              >
                Explore Styles
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {wishlistProducts.map((p) => (
                <ProductCard key={p.id} product={p} />
              ))}
            </div>
          )}
        </div>
      )}

      {/* Profile & Saved Addresses */}
      {tab === 'profile' && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void saveUserProfile({
              displayName: profileName,
              phone,
              defaultAddress: address,
              defaultCity: city,
              defaultState: state,
            });
          }}
          className="max-w-xl bg-white rounded-3xl border border-pink-100 p-6 space-y-4"
        >
          <div className="flex items-center gap-2 text-zinc-900 font-display text-xl font-semibold">
            <MapPin className="w-5 h-5 text-pink-500" />
            <h2>Profile &amp; Default Delivery Address</h2>
          </div>

          <div>
            <label className="block text-xs font-medium text-zinc-700 mb-1">Full Name</label>
            <input
              type="text"
              required
              value={profileName}
              onChange={(e) => setProfileName(e.target.value)}
              className="w-full h-11 px-3.5 rounded-xl border border-pink-200 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-zinc-700 mb-1">Phone Number</label>
            <input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+234..."
              className="w-full h-11 px-3.5 rounded-xl border border-pink-200 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-zinc-700 mb-1">Default Street Address</label>
            <input
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="Enter your delivery street address"
              className="w-full h-11 px-3.5 rounded-xl border border-pink-200 text-sm"
            />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">State</label>
              <select
                value={state}
                onChange={(e) => setState(e.target.value)}
                className="w-full h-11 px-3.5 rounded-xl border border-pink-200 text-sm bg-white"
              >
                {NIGERIAN_STATES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">City / Area</label>
              <input
                type="text"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder="Sango / Ifo"
                className="w-full h-11 px-3.5 rounded-xl border border-pink-200 text-sm"
              />
            </div>
          </div>

          <button
            type="submit"
            className="px-6 py-3 rounded-xl bg-pink-500 text-white text-sm font-semibold hover:bg-pink-600 transition-colors cursor-pointer"
          >
            Save Profile
          </button>
        </form>
      )}
    </div>
  );
};
