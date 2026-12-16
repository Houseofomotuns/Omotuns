import React, { useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Building2,
  Check,
  CheckCircle2,
  Copy,
  FileText,
  Loader2,
  Mail,
  MapPin,
  MessageCircle,
  Minus,
  Phone,
  Plus,
  RefreshCw,
  ShoppingBag,
  Store,
  Trash2,
  Truck,
  Upload,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { compressReceiptImage } from '../lib/media';
import { BRAND_LOGO_URL, DeliveryMethod, NIGERIAN_STATES, normalizeOrderStatus } from '../types';
import { formatNaira } from '../utils/format';
import { buildOrderConfirmationEmail } from '../utils/orderEmail';
import { getVariantAvailableStock, hasColorVariants } from '../utils/variants';

const MINIMUM_ORDER_AMOUNT = 1000;
const BANK_NAME = 'MONIEPOINT';
const ACCOUNT_NAME = 'OMOTUNS BEAUTY WORLD';
const ACCOUNT_NUMBER = '5362806791';
const CHECKOUT_DRAFT_KEY = 'hoo_checkout_draft_v1';
const MAX_ORIGINAL_FILE_BYTES = 10 * 1024 * 1024; // 10MB

interface CheckoutDraft {
  customerName?: string;
  customerEmail?: string;
  customerPhone?: string;
  address?: string;
  city?: string;
  state?: string;
  deliveryMethod?: DeliveryMethod | null;
  recipientIsMe?: boolean;
  recipientName?: string;
  recipientPhone?: string;
  orderNote?: string;
  receiptImage?: string;
  receiptFileName?: string;
  receiptBytes?: number;
}

function loadCheckoutDraft(): CheckoutDraft {
  try {
    const raw = localStorage.getItem(CHECKOUT_DRAFT_KEY);
    return raw ? (JSON.parse(raw) as CheckoutDraft) : {};
  } catch {
    return {};
  }
}

function saveCheckoutDraft(draft: CheckoutDraft): void {
  try {
    localStorage.setItem(CHECKOUT_DRAFT_KEY, JSON.stringify(draft));
  } catch {
    // Fallback: if receipt pushes localStorage over quota, keep all form fields safe
    try {
      const { receiptImage: _omit, ...fieldsOnly } = draft;
      localStorage.setItem(CHECKOUT_DRAFT_KEY, JSON.stringify(fieldsOnly));
    } catch {
      // ignore storage quota errors
    }
  }
}

function clearCheckoutDraft(): void {
  try {
    localStorage.removeItem(CHECKOUT_DRAFT_KEY);
  } catch {
    // ignore
  }
}

function isPdfDataUrl(value?: string): boolean {
  if (!value) return false;
  return value.startsWith('data:application/pdf') || value.toLowerCase().includes('.pdf');
}

function formatKb(bytes: number): string {
  if (!bytes || bytes <= 0) return '';
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

export const CartCheckoutView: React.FC<{ mode: 'cart' | 'checkout' | 'order-success' }> = ({
  mode,
}) => {
  const {
    cart,
    products,
    cartSubtotal,
    updateCartQuantity,
    removeFromCart,
    calculateDeliveryFee,
    calculateWaybillFee,
    settings,
    navigate,
    user,
    userProfile,
    placeBankTransferOrder,
    sendOrderConfirmationEmail,
    lastOrder,
    showToast,
  } = useStore();

  const initialDraft = React.useMemo(() => loadCheckoutDraft(), []);

  const [customerName, setCustomerName] = useState(
    initialDraft.customerName ?? (userProfile?.displayName || user?.displayName || '')
  );
  const [customerEmail, setCustomerEmail] = useState(
    initialDraft.customerEmail ?? (userProfile?.email || user?.email || '')
  );
  const [customerPhone, setCustomerPhone] = useState(
    initialDraft.customerPhone ?? (userProfile?.phone || '')
  );
  const [address, setAddress] = useState(
    initialDraft.address ?? (userProfile?.defaultAddress || '')
  );
  const [city, setCity] = useState(initialDraft.city ?? (userProfile?.defaultCity || ''));
  const [state, setState] = useState(
    initialDraft.state ?? (userProfile?.defaultState || 'Ogun')
  );
  const [deliveryMethod, setDeliveryMethod] = useState<DeliveryMethod | null>(
    initialDraft.deliveryMethod ?? null
  );
  const [recipientIsMe, setRecipientIsMe] = useState(
    initialDraft.recipientIsMe ?? true
  );
  const [recipientName, setRecipientName] = useState(initialDraft.recipientName ?? '');
  const [recipientPhone, setRecipientPhone] = useState(initialDraft.recipientPhone ?? '');
  const [orderNote, setOrderNote] = useState(initialDraft.orderNote ?? '');
  const [receiptImage, setReceiptImage] = useState<string>(initialDraft.receiptImage ?? '');
  const [receiptFileName, setReceiptFileName] = useState<string>(
    initialDraft.receiptFileName ?? ''
  );
  const [receiptBytes, setReceiptBytes] = useState<number>(initialDraft.receiptBytes ?? 0);
  const [uploadingReceipt, setUploadingReceipt] = useState(false);
  const [receiptError, setReceiptError] = useState<string | null>(null);
  const [copiedAccount, setCopiedAccount] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [placingOrder, setPlacingOrder] = useState(false);

  const receiptInputRef = useRef<HTMLInputElement>(null);

  React.useEffect(() => {
    if (userProfile) {
      if (!customerName) setCustomerName(userProfile.displayName || '');
      if (!customerEmail) setCustomerEmail(userProfile.email || user?.email || '');
      if (!customerPhone) setCustomerPhone(userProfile.phone || '');
      if (!address) setAddress(userProfile.defaultAddress || '');
      if (!city) setCity(userProfile.defaultCity || '');
      if (!initialDraft.state && userProfile.defaultState) setState(userProfile.defaultState);
    } else if (user?.email && !customerEmail) {
      setCustomerEmail(user.email);
    }
  }, [userProfile, user, customerName, customerEmail, customerPhone, address, city, initialDraft.state]);

  // Keep checkout draft + receipt backed up in localStorage across steps or accidental reloads
  React.useEffect(() => {
    if (mode !== 'checkout' && mode !== 'cart') return;
    saveCheckoutDraft({
      customerName,
      customerEmail,
      customerPhone,
      address,
      city,
      state,
      deliveryMethod,
      recipientIsMe,
      recipientName,
      recipientPhone,
      orderNote,
      receiptImage,
      receiptFileName,
      receiptBytes,
    });
  }, [
    mode,
    customerName,
    customerEmail,
    customerPhone,
    address,
    city,
    state,
    deliveryMethod,
    recipientIsMe,
    recipientName,
    recipientPhone,
    orderNote,
    receiptImage,
    receiptFileName,
    receiptBytes,
  ]);

  const effectiveMethodForSummary: DeliveryMethod = deliveryMethod || 'Ifo / Sango Delivery';
  const deliveryFee = deliveryMethod
    ? calculateDeliveryFee(cartSubtotal, state, deliveryMethod)
    : mode === 'cart'
    ? calculateDeliveryFee(cartSubtotal, state, effectiveMethodForSummary)
    : 0;
  const waybillFee = deliveryMethod ? calculateWaybillFee(deliveryMethod) : 0;
  const grandTotal = cartSubtotal + deliveryFee + waybillFee;
  const belowMinimumOrder = cartSubtotal < MINIMUM_ORDER_AMOUNT;
  const freeDeliveryRemaining = Math.max(0, settings.freeDeliveryThreshold - cartSubtotal);
  const freeDeliveryProgress = Math.min(100, (cartSubtotal / settings.freeDeliveryThreshold) * 100);

  const handleSelectDeliveryMethod = (method: DeliveryMethod) => {
    setDeliveryMethod(method);
    setFormError(null);
    if (method === 'Ifo / Sango Delivery') {
      setState('Ogun');
    } else if (method === 'Waybill (outside Ogun State)' && state === 'Ogun') {
      setState('Lagos');
    }
  };

  const handleCopyAccountNumber = async () => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(ACCOUNT_NUMBER);
      } else {
        const el = document.createElement('textarea');
        el.value = ACCOUNT_NUMBER;
        document.body.appendChild(el);
        el.select();
        document.execCommand('copy');
        document.body.removeChild(el);
      }
      setCopiedAccount(true);
      showToast(`Account number ${ACCOUNT_NUMBER} copied!`, 'success');
      window.setTimeout(() => setCopiedAccount(false), 2500);
    } catch {
      showToast(`Account number: ${ACCOUNT_NUMBER}`, 'info');
    }
  };

  const openReceiptPicker = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (uploadingReceipt) return;
    setReceiptError(null);
    if (receiptInputRef.current) {
      receiptInputRef.current.value = '';
      receiptInputRef.current.click();
    }
  };

  const handleReceiptUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    e.preventDefault();
    e.stopPropagation();
    const file = e.target.files?.[0];
    if (!file) return;

    setFormError(null);
    setReceiptError(null);

    if (file.size > MAX_ORIGINAL_FILE_BYTES) {
      const msg = 'Photo too large. Please pick a smaller photo or screenshot.';
      setReceiptError(msg);
      showToast(msg, 'error');
      e.target.value = '';
      return;
    }

    const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
    const isImage =
      file.type.startsWith('image/') ||
      /\.(jpe?g|png|webp|gif|bmp|heic|heif|avif)$/i.test(file.name);

    if (!isPdf && !isImage) {
      const msg = 'Please select an image (JPG, PNG, WEBP, screenshot) or a PDF receipt.';
      setReceiptError(msg);
      showToast(msg, 'error');
      e.target.value = '';
      return;
    }

    setUploadingReceipt(true);
    try {
      if (isPdf) {
        if (file.size > 320 * 1024) {
          const msg = 'PDF receipt is too large. Please upload a screenshot or a PDF under 300KB.';
          setReceiptError(msg);
          showToast(msg, 'error');
          return;
        }
        const pdfUrl = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result || ''));
          reader.onerror = () => reject(new Error('Failed to read PDF'));
          reader.readAsDataURL(file);
        });
        if (!pdfUrl || pdfUrl.length > 440000) {
          const msg = 'PDF receipt is too large. Please upload a screenshot photo instead.';
          setReceiptError(msg);
          showToast(msg, 'error');
          return;
        }
        setReceiptImage(pdfUrl);
        setReceiptFileName(file.name);
        setReceiptBytes(file.size);
        showToast('PDF Receipt Uploaded!', 'success');
      } else {
        const { dataUrl, compressedBytes } = await compressReceiptImage(file);
        setReceiptImage(dataUrl);
        setReceiptFileName(file.name);
        setReceiptBytes(compressedBytes);
        showToast('Payment receipt compressed and ready!', 'success');
      }
    } catch {
      const msg = 'Could not process this photo. Please try a screenshot or smaller image.';
      setReceiptError(msg);
      showToast(msg, 'error');
    } finally {
      setUploadingReceipt(false);
      e.target.value = '';
    }
  };

  // --- ORDER SUCCESS VIEW ---
  if (mode === 'order-success') {
    if (!lastOrder) {
      return (
        <div className="max-w-xl mx-auto px-4 py-16 text-center">
          <h1 className="font-display text-2xl font-semibold text-zinc-900">No recent order found</h1>
          <button
            type="button"
            onClick={() => navigate('shop')}
            className="mt-5 px-6 py-3 rounded-xl bg-pink-500 text-white text-sm font-semibold cursor-pointer"
          >
            Continue Shopping
          </button>
        </div>
      );
    }

    const currentStatus = normalizeOrderStatus(lastOrder.status);
    const isPaidVerified = currentStatus !== 'Awaiting Verification' && currentStatus !== 'Cancelled';
    const isPickup =
      lastOrder.deliveryMethod === 'Pick up in store' || lastOrder.deliveryMethod === 'Pickup';
    const waPhone = settings.whatsappNumber.replace(/[^0-9]/g, '') || '2348026664757';
    const waText = encodeURIComponent(
      `Hello House of Omotuns! I just placed order ${lastOrder.orderNumber} (${formatNaira(
        lastOrder.total
      )}, Bank Transfer to ${BANK_NAME} ${ACCOUNT_NUMBER}) and uploaded my payment receipt. Please verify my payment.${
        isPickup
          ? ` Store Pickup Address: ${settings.pickupAddress}`
          : ` Store Address: ${settings.pickupAddress}`
      }`
    );
    const emailReceipt = buildOrderConfirmationEmail(lastOrder);

    return (
      <div className="max-w-2xl mx-auto px-4 sm:px-6 py-10 pb-24">
        <div className="bg-white rounded-3xl border border-pink-100 p-6 sm:p-10 text-center shadow-sm">
          <div className="w-16 h-16 rounded-full bg-amber-50 text-amber-600 flex items-center justify-center mx-auto border border-amber-200">
            <CheckCircle2 className="w-9 h-9" />
          </div>
          <p className="mt-4 text-xs font-bold uppercase tracking-widest text-amber-700">
            {isPaidVerified ? `Order ${currentStatus}` : 'Awaiting Verification'}
          </p>
          <h1 className="mt-1 font-display text-2xl sm:text-3xl font-semibold text-zinc-950">
            Thank you, {lastOrder.customerName}
          </h1>
          <p className="mt-2 text-sm font-medium text-zinc-700">
            {isPaidVerified
              ? 'Your payment has been confirmed and your order is now processing.'
              : 'Your receipt is received. Admin is verifying your payment. Processing will start after Admin confirms.'}
          </p>
          <p className="mt-2 text-sm text-zinc-600">
            Order ID:{' '}
            <span className="font-mono font-bold text-zinc-950">{lastOrder.orderNumber}</span>
          </p>

          <div className="mt-6 rounded-2xl bg-[#FFF1F2] border border-[#D4AF37]/30 p-5 text-left space-y-3 text-sm">
            <div className="flex justify-between gap-2">
              <span className="text-zinc-500">Order Status</span>
              <span
                className={`px-2.5 py-0.5 rounded-full text-xs font-bold border ${
                  isPaidVerified
                    ? 'bg-emerald-100 text-emerald-800 border-emerald-200'
                    : 'bg-amber-100 text-amber-800 border-amber-300'
                }`}
              >
                {currentStatus}
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-zinc-500">Bank Transfer Details</span>
              <span className="font-semibold text-[#0A0A0A] text-right">
                {BANK_NAME} · {ACCOUNT_NAME} · {ACCOUNT_NUMBER}
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-zinc-500">Delivery Method</span>
              <span className="font-medium text-[#0A0A0A]">{lastOrder.deliveryMethod}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-zinc-500">{isPickup ? 'Pickup Location' : 'Delivery Address'}</span>
              <span className="font-medium text-[#0A0A0A] text-right max-w-[60%]">
                {lastOrder.address}
                {!isPickup && lastOrder.city ? `, ${lastOrder.city}, ${lastOrder.state}` : ''}
              </span>
            </div>
            {lastOrder.recipientIsMe === false && lastOrder.recipientName && (
              <div className="flex justify-between gap-2">
                <span className="text-zinc-500">Recipient</span>
                <span className="font-medium text-[#0A0A0A] text-right">
                  {lastOrder.recipientName} ({lastOrder.recipientPhone})
                </span>
              </div>
            )}
            {lastOrder.orderNote && (
              <div className="flex justify-between gap-2">
                <span className="text-zinc-500">Order Note</span>
                <span className="font-medium text-[#0A0A0A] text-right max-w-[60%]">
                  {lastOrder.orderNote}
                </span>
              </div>
            )}

            {/* Purchased Items Summary */}
            <div className="pt-3 border-t border-[#D4AF37]/30 space-y-2.5">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#9A7210]">
                Items Ordered ({lastOrder.items.length})
              </p>
              {lastOrder.items.map((item, idx) => (
                <div key={`${item.productId}-${idx}`} className="flex items-center gap-3 text-xs">
                  <img
                    src={item.image || BRAND_LOGO_URL}
                    alt={item.name}
                    referrerPolicy="no-referrer"
                    onError={(e) => {
                      e.currentTarget.src = BRAND_LOGO_URL;
                    }}
                    className="w-10 h-10 rounded-lg object-cover bg-white border border-pink-100 shrink-0"
                  />
                  <div className="flex-1 min-w-0">
                    <p className="font-semibold text-[#0A0A0A] truncate">{item.name}</p>
                    <p className="text-zinc-500">
                      Size: {item.size} · <strong className="text-zinc-800">Color: {item.color}</strong> · Qty: {item.quantity}
                    </p>
                  </div>
                  <span className="font-semibold text-[#9A7210] tabular-nums shrink-0">
                    {formatNaira(item.price * item.quantity)}
                  </span>
                </div>
              ))}
            </div>

            <div className="pt-2 border-t border-[#D4AF37]/30 space-y-1 text-xs">
              <div className="flex justify-between text-zinc-600">
                <span>Subtotal</span>
                <span className="tabular-nums">{formatNaira(lastOrder.subtotal)}</span>
              </div>
              <div className="flex justify-between text-zinc-600">
                <span>Delivery Fee</span>
                <span className="tabular-nums">
                  {lastOrder.deliveryFee === 0 ? '₦0 (Free)' : formatNaira(lastOrder.deliveryFee)}
                </span>
              </div>
              {lastOrder.waybillFee && lastOrder.waybillFee > 0 ? (
                <div className="flex justify-between text-zinc-600">
                  <span>Waybill Park Fee</span>
                  <span className="tabular-nums">{formatNaira(lastOrder.waybillFee)}</span>
                </div>
              ) : null}
              <div className="flex justify-between text-base font-bold text-[#0A0A0A] pt-1.5 border-t border-[#D4AF37]/20 tabular-nums">
                <span>Amount Paid</span>
                <span className="text-[#9A7210]">{formatNaira(lastOrder.total)}</span>
              </div>
            </div>

            {lastOrder.receiptImage && (
              <div className="pt-3 border-t border-[#D4AF37]/30">
                <p className="text-xs font-semibold uppercase tracking-wider text-[#9A7210] mb-2">
                  Uploaded Payment Receipt
                </p>
                {isPdfDataUrl(lastOrder.receiptImage) ? (
                  <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white border border-pink-200 text-xs font-semibold text-zinc-800">
                    <FileText className="w-4 h-4 text-[#EC4899]" />
                    <span>PDF Payment Receipt Attached</span>
                  </div>
                ) : (
                  <img
                    src={lastOrder.receiptImage}
                    alt="Uploaded Payment Receipt"
                    className="w-full max-h-56 object-contain rounded-xl bg-white border border-pink-200 p-1"
                  />
                )}
              </div>
            )}
          </div>

          <div className="mt-4 rounded-2xl bg-emerald-50/70 border border-emerald-200 p-3.5 text-left text-xs text-emerald-900 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <p className="font-semibold">
                Order receipt prepared for {lastOrder.customerEmail}
              </p>
              <p className="text-[11px] text-emerald-700 truncate max-w-sm">
                Tracking link: {emailReceipt.trackingUrl}
              </p>
            </div>
            <button
              type="button"
              onClick={() => void sendOrderConfirmationEmail(lastOrder, { copyAndOpenMail: true })}
              className="px-3 py-1.5 rounded-lg bg-white border border-emerald-300 text-emerald-800 font-semibold hover:bg-emerald-100 inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
            >
              <Mail className="w-3.5 h-3.5" />
              <span>Email Copy</span>
            </button>
          </div>

          <div className="mt-6 grid grid-cols-1 sm:grid-cols-3 gap-3">
            <button
              type="button"
              onClick={() => navigate('tracking')}
              className="h-12 rounded-xl bg-[#0A0A0A] text-[#D4AF37] border border-[#D4AF37]/60 text-sm font-semibold hover:bg-[#D4AF37] hover:text-[#0A0A0A] transition-colors cursor-pointer"
            >
              Track My Order
            </button>
            <button
              type="button"
              onClick={() => navigate('shop')}
              className="h-12 rounded-xl bg-[#EC4899] text-white text-sm font-semibold hover:bg-pink-600 transition-colors cursor-pointer"
            >
              Continue Shopping
            </button>
            <a
              href={`https://wa.me/${waPhone}?text=${waText}`}
              target="_blank"
              rel="noopener noreferrer"
              className="h-12 rounded-xl bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 transition-colors inline-flex items-center justify-center gap-2"
            >
              <MessageCircle className="w-4 h-4" />
              <span>Chat on WhatsApp</span>
            </a>
          </div>
        </div>
      </div>
    );
  }

  // --- EMPTY CART STATE ---
  if (cart.length === 0) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16 pb-24 text-center">
        <div className="w-16 h-16 rounded-full bg-rose-50 text-pink-500 flex items-center justify-center mx-auto mb-4">
          <ShoppingBag className="w-8 h-8" />
        </div>
        <h1 className="font-display text-2xl sm:text-3xl font-semibold text-zinc-900">
          Your shopping bag is empty
        </h1>
        <p className="mt-2 text-sm text-zinc-500">
          Discover our latest clothes, bags, sunglasses, shoes, watches, and kiddies styles.
        </p>
        <button
          type="button"
          onClick={() => navigate('shop')}
          className="mt-6 px-6 py-3 rounded-xl bg-pink-500 text-white text-sm font-semibold hover:bg-pink-600 transition-colors cursor-pointer"
        >
          Explore Collection
        </button>
      </div>
    );
  }

  // --- CHECKOUT SUBMISSION ---
  const submitCheckout = async () => {
    setFormError(null);

    if (belowMinimumOrder) {
      const msg = 'Minimum order value is ₦1,000';
      setFormError(msg);
      showToast(msg, 'error');
      return;
    }

    if (!deliveryMethod) {
      const msg = 'Please choose delivery method';
      setFormError(msg);
      showToast(msg, 'error');
      return;
    }

    if (!customerName.trim() || !customerPhone.trim() || !customerEmail.trim().includes('@')) {
      const msg = 'Please complete your Full Name, Phone Number, and valid Email.';
      setFormError(msg);
      showToast(msg, 'error');
      return;
    }

    if (deliveryMethod !== 'Pick up in store' && (!address.trim() || !city.trim())) {
      const msg = 'Please enter your delivery street address and city/LGA.';
      setFormError(msg);
      showToast(msg, 'error');
      return;
    }

    if (!recipientIsMe && (!recipientName.trim() || !recipientPhone.trim())) {
      const msg = 'Please enter the recipient full name and phone number.';
      setFormError(msg);
      showToast(msg, 'error');
      return;
    }

    if (uploadingReceipt) {
      const msg = 'Please wait — compressing your receipt...';
      setFormError(msg);
      showToast(msg, 'info');
      return;
    }

    if (!receiptImage) {
      const msg = 'Upload receipt to continue';
      setFormError(msg);
      showToast(msg, 'error');
      return;
    }

    setPlacingOrder(true);
    try {
      const created = await placeBankTransferOrder({
        customerName,
        customerEmail,
        customerPhone,
        address,
        city,
        state,
        deliveryMethod,
        recipientIsMe,
        recipientName: recipientIsMe ? undefined : recipientName,
        recipientPhone: recipientIsMe ? undefined : recipientPhone,
        orderNote,
        receiptImage,
      });
      clearCheckoutDraft();
      setReceiptImage('');
      setReceiptFileName('');
      setReceiptBytes(0);
      showToast(`Order ${created.orderNumber} placed! Payment awaiting verification.`, 'success');
      navigate('order-success');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to place order. Please try again.';
      setFormError(msg);
      showToast(msg, 'error');
    } finally {
      setPlacingOrder(false);
    }
  };

  // --- CART VIEW ---
  if (mode === 'cart') {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 pb-24">
        <div className="flex items-center justify-between mb-6">
          <h1 className="font-display text-2xl sm:text-3xl font-semibold text-zinc-950">
            Shopping Bag
          </h1>
          <button
            type="button"
            onClick={() => navigate('shop')}
            className="text-xs sm:text-sm font-semibold text-pink-600 hover:text-pink-700 cursor-pointer"
          >
            Continue Shopping
          </button>
        </div>

        {belowMinimumOrder && (
          <div className="mb-6 rounded-2xl bg-rose-50 border border-rose-200 p-4 flex items-center gap-2.5 text-sm font-semibold text-rose-700">
            <AlertCircle className="w-5 h-5 shrink-0" />
            <span>Minimum order value is ₦1,000</span>
          </div>
        )}

        {/* Free Delivery Progress */}
        <div className="rounded-2xl bg-[#FFF1F2] border border-[#D4AF37]/30 p-4 mb-6">
          <div className="flex items-center gap-2 text-xs sm:text-sm font-medium text-[#0A0A0A]">
            <Truck className="w-4 h-4 text-[#9A7210] shrink-0" />
            {freeDeliveryRemaining > 0 ? (
              <span>
                Add <strong className="text-[#9A7210]">{formatNaira(freeDeliveryRemaining)}</strong> more to unlock{' '}
                <strong className="text-[#EC4899]">Free Delivery</strong>!
              </span>
            ) : (
              <span className="text-emerald-700 font-semibold">
                You have unlocked Free Delivery!
              </span>
            )}
          </div>
          <div className="mt-2.5 h-2 rounded-full bg-pink-100 overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-[#EC4899] to-[#D4AF37] transition-all duration-300"
              style={{ width: `${freeDeliveryProgress}%` }}
            />
          </div>
        </div>

        <div className="grid lg:grid-cols-12 gap-8 items-start">
          {/* Bag Items */}
          <div className="lg:col-span-8 space-y-4">
            {cart.map((item) => {
              const liveProduct = products.find((p) => p.id === item.productId);
              const availForColor = liveProduct
                ? getVariantAvailableStock(liveProduct, item.color, item.size)
                : null;
              const isPerColor = Boolean(liveProduct && hasColorVariants(liveProduct));
              return (
              <div
                key={item.id}
                className="flex gap-4 p-4 rounded-2xl bg-white border border-pink-100 items-center"
              >
                <img
                  src={item.image || BRAND_LOGO_URL}
                  alt={item.name}
                  referrerPolicy="no-referrer"
                  onError={(e) => {
                    e.currentTarget.src = BRAND_LOGO_URL;
                  }}
                  className="w-20 h-20 sm:w-24 sm:h-24 rounded-xl object-cover bg-[#FFF1F2] shrink-0 cursor-pointer"
                  onClick={() => navigate('product', { productId: item.productId })}
                />
                <div className="flex-1 min-w-0">
                  <h3 className="text-sm sm:text-base font-semibold text-[#0A0A0A] truncate">
                    {item.name}
                  </h3>
                  <p className="text-xs text-zinc-500 mt-0.5">
                    Size: {item.size} · <strong className="text-zinc-800">Color: {item.color}</strong>
                  </p>
                  {availForColor !== null && availForColor <= 5 && (
                    <p className="text-[11px] font-semibold text-orange-700 mt-0.5">
                      Only {availForColor} {isPerColor ? item.color : ''} left
                    </p>
                  )}
                  <p className="text-sm font-bold text-[#9A7210] mt-1.5 tabular-nums">
                    {formatNaira(item.price)}
                  </p>
                </div>

                <div className="flex flex-col sm:flex-row items-end sm:items-center gap-2">
                  <div className="flex items-center border border-pink-200 rounded-xl h-10 bg-white">
                    <button
                      type="button"
                      onClick={() => void updateCartQuantity(item.id, item.quantity - 1)}
                      className="w-9 h-full flex items-center justify-center text-zinc-600 hover:text-pink-600 cursor-pointer"
                      aria-label="Decrease quantity"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <span className="w-8 text-center text-xs font-semibold tabular-nums">
                      {item.quantity}
                    </span>
                    <button
                      type="button"
                      onClick={() => void updateCartQuantity(item.id, item.quantity + 1)}
                      className="w-9 h-full flex items-center justify-center text-zinc-600 hover:text-pink-600 cursor-pointer"
                      aria-label="Increase quantity"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => void removeFromCart(item.id)}
                    className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-zinc-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                    aria-label="Remove item"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
              );
            })}
          </div>

          {/* Summary & Delivery Calculator */}
          <div className="lg:col-span-4 bg-white rounded-3xl border border-[#D4AF37]/30 p-6 space-y-5">
            <h2 className="font-display text-xl font-semibold text-[#0A0A0A]">Order Summary</h2>

            <div>
              <label className="block text-xs font-medium text-zinc-600 mb-1.5">
                Estimate Delivery State
              </label>
              <select
                value={state}
                onChange={(e) => setState(e.target.value)}
                className="w-full h-11 px-3 rounded-xl border border-[#D4AF37]/40 bg-white text-sm text-[#0A0A0A]"
              >
                {NIGERIAN_STATES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-2.5 text-sm border-t border-[#D4AF37]/25 pt-4">
              <div className="flex justify-between text-zinc-600">
                <span>Subtotal</span>
                <span className="font-semibold text-[#0A0A0A] tabular-nums">
                  {formatNaira(cartSubtotal)}
                </span>
              </div>
              <div className="flex justify-between text-zinc-600">
                <span>Estimated Delivery ({state})</span>
                <span className="font-semibold text-[#0A0A0A] tabular-nums">
                  {deliveryFee === 0 ? 'Free' : formatNaira(deliveryFee)}
                </span>
              </div>
              <div className="flex justify-between text-base font-bold text-[#0A0A0A] pt-2 border-t border-[#D4AF37]/25 tabular-nums">
                <span>Total</span>
                <span className="text-[#9A7210]">{formatNaira(grandTotal)}</span>
              </div>
            </div>

            <button
              type="button"
              disabled={belowMinimumOrder}
              onClick={() => navigate('checkout')}
              className="w-full h-12 rounded-xl bg-[#EC4899] text-white text-sm font-semibold hover:bg-[#D4AF37] hover:text-[#0A0A0A] disabled:bg-zinc-200 disabled:text-zinc-500 transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <span>{belowMinimumOrder ? 'Minimum order value is ₦1,000' : 'Proceed to Checkout'}</span>
              {!belowMinimumOrder && <ArrowRight className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </div>
    );
  }

  // --- CHECKOUT VIEW (4-STEP BANK TRANSFER + RECEIPT UPLOAD) ---
  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 pb-24">
      <button
        type="button"
        onClick={() => navigate('cart')}
        className="inline-flex items-center gap-2 text-xs sm:text-sm font-medium text-zinc-600 hover:text-pink-600 mb-6 cursor-pointer"
      >
        <ArrowLeft className="w-4 h-4" />
        Back to Bag
      </button>

      <h1 className="font-display text-2xl sm:text-3xl font-semibold text-zinc-950 mb-2">
        Checkout
      </h1>
      <p className="text-xs sm:text-sm text-zinc-500 mb-6">
        Complete steps 1 to 4 below: choose delivery, add your contact, transfer total via bank transfer, and upload your receipt.
      </p>

      {belowMinimumOrder && (
        <div className="mb-6 rounded-2xl bg-rose-50 border border-rose-200 p-4 flex items-center gap-2.5 text-sm font-semibold text-rose-700">
          <AlertCircle className="w-5 h-5 shrink-0" />
          <span>Minimum order value is ₦1,000</span>
        </div>
      )}

      <div className="grid lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-7 space-y-6">
          {/* STEP 1: DELIVERY */}
          <div className="bg-white rounded-3xl border border-pink-100 p-5 sm:p-6 space-y-4 shadow-sm">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-widest text-[#EC4899]">
                Step 1 of 4 · Delivery
              </p>
              <h2 className="font-display text-xl font-semibold text-zinc-900 mt-0.5">
                How do you want us to handle it?
              </h2>
            </div>

            <div className="space-y-3">
              {/* OPTION A: Pick up in store */}
              <button
                type="button"
                onClick={() => handleSelectDeliveryMethod('Pick up in store')}
                className={`w-full p-4 rounded-2xl border-2 text-left transition-all cursor-pointer ${
                  deliveryMethod === 'Pick up in store'
                    ? 'border-[#EC4899] bg-[#FFF1F2]/80 shadow-sm'
                    : 'border-pink-100 hover:border-pink-300 bg-white'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <div
                      className={`mt-0.5 w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 ${
                        deliveryMethod === 'Pick up in store'
                          ? 'border-[#EC4899] bg-[#EC4899]'
                          : 'border-zinc-300'
                      }`}
                    >
                      {deliveryMethod === 'Pick up in store' && (
                        <span className="w-2 h-2 rounded-full bg-white" />
                      )}
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <Store className="w-4 h-4 text-[#EC4899]" />
                        <span className="text-sm font-bold text-zinc-950">Pick up in store</span>
                      </div>
                      <p className="text-xs text-zinc-600 mt-0.5">
                        Collect it yourself — no delivery fee
                      </p>
                    </div>
                  </div>
                  <span className="text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-lg shrink-0">
                    ₦0
                  </span>
                </div>

                {deliveryMethod === 'Pick up in store' && (
                  <div className="mt-3.5 pt-3.5 border-t border-pink-200/80 text-xs text-zinc-700 space-y-2">
                    <p>
                      Pay now and collect your items from our store. We&apos;ll email you as soon as your payment is verified and the order is ready for pickup.
                    </p>
                    <div className="rounded-xl bg-white border border-pink-200 p-3 space-y-1">
                      <p className="font-bold text-[#0A0A0A]">
                        PICKUP LOCATION: {settings.pickupAddress}
                      </p>
                      <p className="text-[#9A7210] font-semibold">
                        OPENING HOURS: Pickup: every day, 10am to 5pm (Monday to Saturday)
                      </p>
                      <p className="text-zinc-600">
                        Bring a valid ID and your order number when collecting
                      </p>
                    </div>
                  </div>
                )}
              </button>

              {/* OPTION B: Ifo / Sango Delivery */}
              <button
                type="button"
                onClick={() => handleSelectDeliveryMethod('Ifo / Sango Delivery')}
                className={`w-full p-4 rounded-2xl border-2 text-left transition-all cursor-pointer ${
                  deliveryMethod === 'Ifo / Sango Delivery'
                    ? 'border-[#EC4899] bg-[#FFF1F2]/80 shadow-sm'
                    : 'border-pink-100 hover:border-pink-300 bg-white'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <div
                      className={`mt-0.5 w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 ${
                        deliveryMethod === 'Ifo / Sango Delivery'
                          ? 'border-[#EC4899] bg-[#EC4899]'
                          : 'border-zinc-300'
                      }`}
                    >
                      {deliveryMethod === 'Ifo / Sango Delivery' && (
                        <span className="w-2 h-2 rounded-full bg-white" />
                      )}
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <Truck className="w-4 h-4 text-[#EC4899]" />
                        <span className="text-sm font-bold text-zinc-950">Ifo / Sango Delivery</span>
                      </div>
                      <p className="text-xs text-zinc-600 mt-0.5">
                        For Ifo, Sango, Ota addresses. A rider brings it to you
                      </p>
                    </div>
                  </div>
                  <span className="text-xs font-bold text-[#9A7210] bg-white border border-[#D4AF37]/40 px-2.5 py-1 rounded-lg shrink-0 tabular-nums">
                    {calculateDeliveryFee(cartSubtotal, 'Ogun', 'Ifo / Sango Delivery') === 0
                      ? 'Free'
                      : formatNaira(
                          calculateDeliveryFee(cartSubtotal, 'Ogun', 'Ifo / Sango Delivery')
                        )}
                  </span>
                </div>

                {deliveryMethod === 'Ifo / Sango Delivery' && (
                  <div className="mt-3 pt-3 border-t border-pink-200/80 text-xs font-medium text-emerald-800">
                    Rider brings it to you. No park fee.
                  </div>
                )}
              </button>

              {/* OPTION C: Waybill (outside Ogun State) */}
              <button
                type="button"
                onClick={() => handleSelectDeliveryMethod('Waybill (outside Ogun State)')}
                className={`w-full p-4 rounded-2xl border-2 text-left transition-all cursor-pointer ${
                  deliveryMethod === 'Waybill (outside Ogun State)'
                    ? 'border-[#EC4899] bg-[#FFF1F2]/80 shadow-sm'
                    : 'border-pink-100 hover:border-pink-300 bg-white'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3">
                    <div
                      className={`mt-0.5 w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 ${
                        deliveryMethod === 'Waybill (outside Ogun State)'
                          ? 'border-[#EC4899] bg-[#EC4899]'
                          : 'border-zinc-300'
                      }`}
                    >
                      {deliveryMethod === 'Waybill (outside Ogun State)' && (
                        <span className="w-2 h-2 rounded-full bg-white" />
                      )}
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <MapPin className="w-4 h-4 text-[#9A7210]" />
                        <span className="text-sm font-bold text-zinc-950">
                          Waybill (outside Ogun State)
                        </span>
                      </div>
                      <p className="text-xs text-zinc-600 mt-0.5">
                        For interstate orders. We take your goods to the park — ₦500 is added.
                      </p>
                    </div>
                  </div>
                  <span className="text-xs font-bold text-[#9A7210] bg-amber-50 border border-amber-300 px-2.5 py-1 rounded-lg shrink-0 tabular-nums">
                    +₦500 Park Fee
                  </span>
                </div>

                {deliveryMethod === 'Waybill (outside Ogun State)' && (
                  <div className="mt-3 pt-3 border-t border-pink-200/80 text-xs text-amber-900 bg-amber-50/90 rounded-xl p-3 font-medium">
                    Take to the park: ₦500 has been added to your total. We drop your goods at the transport park for your waybill. Ifo / Sango deliveries don&apos;t need this.
                  </div>
                )}
              </button>
            </div>
          </div>

          {/* STEP 2: CONTACT & NOTES */}
          <div className="bg-white rounded-3xl border border-pink-100 p-5 sm:p-6 space-y-4 shadow-sm">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-widest text-[#EC4899]">
                Step 2 of 4 · Contact &amp; Notes
              </p>
              <h2 className="font-display text-xl font-semibold text-zinc-900 mt-0.5">
                Your Contact &amp; Delivery Information
              </h2>
            </div>

            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-zinc-700 mb-1">Full Name *</label>
                <input
                  type="text"
                  required
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="Omotunde Adeyemi"
                  className="w-full h-11 px-3.5 rounded-xl border border-pink-200 text-sm focus:outline-none focus:border-pink-500"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-700 mb-1">Phone Number *</label>
                <input
                  type="tel"
                  required
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  placeholder="+234 801 234 5678"
                  className="w-full h-11 px-3.5 rounded-xl border border-pink-200 text-sm focus:outline-none focus:border-pink-500"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">
                Email Address * (for receipt confirmation &amp; tracking)
              </label>
              <input
                type="email"
                required
                value={customerEmail}
                onChange={(e) => setCustomerEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full h-11 px-3.5 rounded-xl border border-pink-200 text-sm focus:outline-none focus:border-pink-500"
              />
            </div>

            {deliveryMethod === 'Pick up in store' ? (
              <div className="rounded-2xl bg-[#FFF1F2] border border-pink-200 p-4 text-xs text-zinc-700 leading-relaxed break-words">
                No address needed — you&apos;ll collect this order from our store at{' '}
                <strong className="text-[#0A0A0A]">{settings.pickupAddress}</strong>.
              </div>
            ) : (
              <>
                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1">
                    Full Delivery Address *
                  </label>
                  <input
                    type="text"
                    required
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    placeholder="House number, street name, nearest bus stop"
                    className="w-full h-11 px-3.5 rounded-xl border border-pink-200 text-sm focus:outline-none focus:border-pink-500"
                  />
                </div>
                <div className="grid sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-zinc-700 mb-1">State *</label>
                    <select
                      value={state}
                      onChange={(e) => setState(e.target.value)}
                      className="w-full h-11 px-3.5 rounded-xl border border-pink-200 text-sm bg-white focus:outline-none focus:border-pink-500"
                    >
                      {NIGERIAN_STATES.map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-zinc-700 mb-1">
                      City / LGA *
                    </label>
                    <input
                      type="text"
                      required
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      placeholder="Ifo, Sango, Ota, Ikeja, Lekki..."
                      className="w-full h-11 px-3.5 rounded-xl border border-pink-200 text-sm focus:outline-none focus:border-pink-500"
                    />
                  </div>
                </div>
              </>
            )}

            {/* Recipient is me Toggle */}
            <div className="pt-2 border-t border-pink-100 space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold text-zinc-900">Recipient is me</p>
                  <p className="text-xs text-zinc-500">
                    Turn off if someone else is receiving or picking up this order
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={recipientIsMe}
                  onClick={() => setRecipientIsMe((prev) => !prev)}
                  className={`relative w-12 h-7 rounded-full transition-colors cursor-pointer shrink-0 ${
                    recipientIsMe ? 'bg-[#EC4899]' : 'bg-zinc-300'
                  }`}
                >
                  <span
                    className={`absolute top-0.5 left-0.5 w-6 h-6 rounded-full bg-white shadow transition-transform ${
                      recipientIsMe ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>

              {!recipientIsMe && (
                <div className="grid sm:grid-cols-2 gap-4 pt-1">
                  <div>
                    <label className="block text-xs font-medium text-zinc-700 mb-1">
                      Recipient Name *
                    </label>
                    <input
                      type="text"
                      required
                      value={recipientName}
                      onChange={(e) => setRecipientName(e.target.value)}
                      placeholder="Full name of receiver"
                      className="w-full h-11 px-3.5 rounded-xl border border-pink-200 text-sm focus:outline-none focus:border-pink-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-zinc-700 mb-1">
                      Recipient Phone *
                    </label>
                    <input
                      type="tel"
                      required
                      value={recipientPhone}
                      onChange={(e) => setRecipientPhone(e.target.value)}
                      placeholder="+234 80..."
                      className="w-full h-11 px-3.5 rounded-xl border border-pink-200 text-sm focus:outline-none focus:border-pink-500"
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Optional Order Notes */}
            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">
                Notes for our team (Optional)
              </label>
              <textarea
                rows={2}
                value={orderNote}
                onChange={(e) => setOrderNote(e.target.value)}
                placeholder="e.g. PICK UP or SEND OUT in your order note"
                className="w-full p-3.5 rounded-xl border border-pink-200 text-sm focus:outline-none focus:border-pink-500"
              />
            </div>
          </div>

          {/* STEP 3: PAYMENT - BANK TRANSFER */}
          <div className="bg-white rounded-3xl border border-[#D4AF37]/45 p-5 sm:p-6 space-y-4 shadow-sm">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-widest text-[#EC4899]">
                Step 3 of 4 · Payment
              </p>
              <h2 className="font-display text-xl font-semibold text-zinc-900 mt-0.5">Payment</h2>
              <p className="text-xs font-semibold text-[#9A7210] mt-0.5">
                Bank Transfer - The only payment method for this store
              </p>
            </div>

            <div className="rounded-2xl bg-[#FFF1F2] border-2 border-[#D4AF37]/50 p-4 sm:p-5 space-y-4">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-[#0A0A0A] text-[#D4AF37] flex items-center justify-center shrink-0">
                  <Building2 className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-zinc-500">
                    Transfer Exact Amount To
                  </p>
                  <p className="text-sm font-extrabold text-[#0A0A0A]">{BANK_NAME}</p>
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-3 text-sm bg-white rounded-2xl border border-pink-100 p-4">
                <div>
                  <p className="text-[11px] uppercase tracking-wider text-zinc-500 font-semibold">
                    Bank Name
                  </p>
                  <p className="font-bold text-[#0A0A0A] mt-0.5">{BANK_NAME}</p>
                </div>
                <div>
                  <p className="text-[11px] uppercase tracking-wider text-zinc-500 font-semibold">
                    Account Name
                  </p>
                  <p className="font-bold text-[#0A0A0A] mt-0.5">{ACCOUNT_NAME}</p>
                </div>
                <div className="sm:col-span-2 pt-2 border-t border-pink-100 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-[11px] uppercase tracking-wider text-zinc-500 font-semibold">
                      Account Number
                    </p>
                    <p className="font-mono text-xl sm:text-2xl font-extrabold text-[#0A0A0A] tracking-wider">
                      {ACCOUNT_NUMBER}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleCopyAccountNumber()}
                    className={`min-h-[44px] px-4 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer shrink-0 ${
                      copiedAccount
                        ? 'bg-emerald-600 text-white'
                        : 'bg-[#0A0A0A] text-[#D4AF37] hover:bg-[#EC4899] hover:text-white'
                    }`}
                  >
                    {copiedAccount ? (
                      <>
                        <Check className="w-4 h-4" />
                        <span>Copied!</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-4 h-4" />
                        <span>Copy</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              <div className="rounded-2xl bg-[#0A0A0A] text-white p-4 text-center">
                <p className="text-[11px] font-bold uppercase tracking-widest text-[#D4AF37]">
                  AMOUNT TO PAY
                </p>
                <p className="text-2xl sm:text-3xl font-extrabold text-white mt-1 tabular-nums">
                  {formatNaira(grandTotal)}
                </p>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-zinc-700">
                <p>
                  Use your order number as the transfer narration. We also accept ATM to POS in store.
                </p>
                <span className="px-3 py-1.5 rounded-lg bg-white border border-pink-200 font-bold text-[#0A0A0A] tabular-nums shrink-0">
                  Amount to Pay: {formatNaira(grandTotal)}
                </span>
              </div>
            </div>
          </div>

          {/* STEP 4: UPLOAD PAYMENT RECEIPT (Decoupled from <form> — never reloads or closes page) */}
          <div className="bg-white rounded-3xl border border-pink-100 p-5 sm:p-6 space-y-4 shadow-sm">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-widest text-[#EC4899]">
                Step 4 of 4 · Proof of Payment
              </p>
              <h2 className="font-display text-xl font-semibold text-zinc-900 mt-0.5">
                Step 2: Upload Payment Receipt
              </h2>
            </div>

            <input
              ref={receiptInputRef}
              id="payment-receipt-upload"
              type="file"
              accept="image/*,.pdf"
              onClick={(e) => {
                e.stopPropagation();
                e.currentTarget.value = '';
              }}
              onChange={(e) => {
                e.preventDefault();
                e.stopPropagation();
                void handleReceiptUpload(e);
              }}
              className="hidden"
            />

            {uploadingReceipt ? (
              <div className="rounded-2xl border-2 border-dashed border-[#EC4899]/60 bg-[#FFF1F2]/80 p-6 sm:p-8 text-center">
                <div className="w-12 h-12 rounded-2xl bg-white border border-pink-200 text-[#EC4899] flex items-center justify-center mx-auto mb-3 shadow-sm">
                  <Loader2 className="w-6 h-6 animate-spin" />
                </div>
                <p className="text-sm font-bold text-[#0A0A0A]">Compressing your receipt...</p>
                <p className="text-xs text-zinc-500 mt-1">
                  Shrinking photo safely so your upload completes fast without crashing
                </p>
              </div>
            ) : !receiptImage ? (
              <button
                type="button"
                onClick={openReceiptPicker}
                className="w-full block rounded-2xl border-2 border-dashed border-[#EC4899]/60 bg-[#FFF1F2]/60 hover:bg-[#FFF1F2] p-6 sm:p-8 text-center cursor-pointer transition-colors"
              >
                <div className="w-12 h-12 rounded-2xl bg-white border border-pink-200 text-[#EC4899] flex items-center justify-center mx-auto mb-3 shadow-sm">
                  <Upload className="w-6 h-6" />
                </div>
                <p className="text-sm font-bold text-[#0A0A0A]">
                  Tap here to upload your proof of payment
                </p>
                <p className="text-xs text-zinc-500 mt-1">
                  Photo, screenshot or PDF - large photos are shrunk automatically
                </p>
                <span className="mt-4 inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#EC4899] text-white text-xs font-bold shadow-sm">
                  <Upload className="w-4 h-4" />
                  <span>Upload payment receipt</span>
                </span>
              </button>
            ) : (
              <div className="rounded-2xl border-2 border-emerald-300 bg-emerald-50/40 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-bold text-emerald-800 min-w-0">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span className="truncate">
                      {isPdfDataUrl(receiptImage)
                        ? 'PDF Receipt Uploaded'
                        : `Receipt Ready${receiptBytes ? ` (${formatKb(receiptBytes)})` : ''}`}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={openReceiptPicker}
                      className="px-3 py-1.5 rounded-lg bg-white border border-pink-200 text-xs font-semibold text-zinc-800 hover:bg-rose-50 inline-flex items-center gap-1 cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>Change</span>
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        setReceiptImage('');
                        setReceiptFileName('');
                        setReceiptBytes(0);
                        setReceiptError(null);
                      }}
                      className="px-3 py-1.5 rounded-lg bg-white border border-rose-200 text-xs font-semibold text-rose-600 hover:bg-rose-50 inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Remove</span>
                    </button>
                  </div>
                </div>

                {isPdfDataUrl(receiptImage) ? (
                  <div className="rounded-xl bg-white border border-emerald-200 p-4 flex items-center gap-3">
                    <FileText className="w-8 h-8 text-[#EC4899] shrink-0" />
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-zinc-900">PDF Receipt Uploaded</p>
                      <p className="text-xs text-zinc-500 truncate">
                        {receiptFileName || 'Payment Receipt PDF'}
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-center gap-3 rounded-xl bg-white border border-emerald-200 p-2.5">
                    <img
                      src={receiptImage}
                      alt="Payment Receipt Preview"
                      className="w-20 h-20 sm:w-24 sm:h-24 object-cover rounded-lg border border-pink-100 bg-zinc-50 shrink-0"
                    />
                    <div className="min-w-0 text-xs space-y-1">
                      <p className="font-semibold text-zinc-900 truncate">
                        {receiptFileName || 'Payment Receipt Photo'}
                      </p>
                      <p className="text-emerald-700 font-medium">
                        Shrunk &amp; ready to place order
                        {receiptBytes ? ` · ${formatKb(receiptBytes)}` : ''}
                      </p>
                    </div>
                  </div>
                )}
              </div>
            )}

            {receiptError && (
              <div
                role="alert"
                className="rounded-2xl bg-rose-50 border border-rose-200 p-3.5 text-xs font-semibold text-rose-700 flex items-start gap-2"
              >
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                <span>{receiptError}</span>
              </div>
            )}
          </div>
        </div>

        {/* Right Summary & Place Order Button */}
        <div className="lg:col-span-5 bg-white rounded-3xl border border-pink-100 p-6 space-y-5 lg:sticky lg:top-24">
          <h2 className="font-display text-xl font-semibold text-zinc-900">Your Order</h2>
          <div className="space-y-3 max-h-64 overflow-y-auto pr-1">
            {cart.map((item) => (
              <div key={item.id} className="flex items-center gap-3 text-sm">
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
                    Size: {item.size} · <strong className="text-zinc-800">Color: {item.color}</strong> · Qty: {item.quantity}
                  </p>
                </div>
                <span className="font-semibold text-zinc-900 tabular-nums">
                  {formatNaira(item.price * item.quantity)}
                </span>
              </div>
            ))}
          </div>

          <div className="space-y-2 border-t border-[#D4AF37]/25 pt-4 text-sm">
            <div className="flex justify-between text-zinc-600">
              <span>Subtotal</span>
              <span className="tabular-nums">{formatNaira(cartSubtotal)}</span>
            </div>
            <div className="flex justify-between text-zinc-600">
              <span>
                Delivery ({deliveryMethod || 'Select step 1'})
              </span>
              <span className="tabular-nums">
                {!deliveryMethod
                  ? '—'
                  : deliveryFee === 0
                  ? '₦0 (Free)'
                  : formatNaira(deliveryFee)}
              </span>
            </div>
            {waybillFee > 0 && (
              <div className="flex justify-between text-amber-800 font-medium">
                <span>Waybill Park Drop-off Fee</span>
                <span className="tabular-nums">{formatNaira(waybillFee)}</span>
              </div>
            )}
            <div className="flex justify-between text-lg font-bold text-[#0A0A0A] pt-2 border-t border-[#D4AF37]/25 tabular-nums">
              <span>Total</span>
              <span className="text-[#9A7210]">{formatNaira(grandTotal)}</span>
            </div>
          </div>

          {formError && (
            <div
              role="alert"
              className="rounded-2xl bg-rose-50 border border-rose-200 p-3.5 text-xs font-semibold text-rose-700 flex items-start gap-2"
            >
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <span>{formError}</span>
            </div>
          )}

          <button
            type="button"
            disabled={placingOrder || uploadingReceipt || !receiptImage || belowMinimumOrder}
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              void submitCheckout();
            }}
            className="w-full h-12 rounded-xl bg-[#EC4899] text-white text-sm font-bold hover:bg-[#0A0A0A] hover:text-[#D4AF37] disabled:bg-zinc-200 disabled:text-zinc-500 transition-colors cursor-pointer inline-flex items-center justify-center gap-2"
          >
            {belowMinimumOrder ? (
              <span>Minimum order value is ₦1,000</span>
            ) : uploadingReceipt ? (
              <span>Compressing your receipt...</span>
            ) : !receiptImage ? (
              <span>Upload receipt to continue</span>
            ) : placingOrder ? (
              <span>Submitting Order...</span>
            ) : (
              <span>Place Order - {formatNaira(grandTotal)}</span>
            )}
          </button>

          <div className="rounded-2xl bg-[#FFF1F2] border border-pink-100 p-3.5 text-center space-y-2">
            <div className="flex flex-wrap items-center justify-center gap-2">
              <a
                href="tel:+2348083723275"
                className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-pink-200 text-xs font-semibold text-[#0A0A0A] hover:border-[#EC4899] hover:text-[#EC4899] transition-colors"
              >
                <Phone className="w-3.5 h-3.5 text-[#EC4899]" />
                <span>Call Us: +234 808 372 3275</span>
              </a>
              <a
                href="https://wa.me/2348026664757"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-700 hover:bg-emerald-100 transition-colors"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                <span>WhatsApp: +234 802 666 4757</span>
              </a>
            </div>
            <div>
              <a
                href="mailto:houseofomotuns@gmail.com"
                className="inline-flex items-center justify-center gap-1.5 text-[11px] font-medium text-[#9A7210] hover:text-[#EC4899] hover:underline"
              >
                <Mail className="w-3.5 h-3.5" />
                <span>Need help? Email houseofomotuns@gmail.com</span>
              </a>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
