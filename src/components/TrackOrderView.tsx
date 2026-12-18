import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Loader2,
  Package,
  Search,
  ShoppingBag,
  Truck,
  XCircle,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import {
  SupabaseOrderRow,
  isColumnMissingError,
  mapSupabaseRowToOrder,
  supabase,
} from '../lib/supabase';
import { Order, OrderStatus, normalizeOrderStatus } from '../types';
import { formatDateTime, formatNaira } from '../utils/format';

function getDisplayStatusLabel(status: OrderStatus): string {
  switch (status) {
    case 'Awaiting Verification':
      return 'Awaiting Verification';
    case 'Paid':
    case 'Processing':
      return `Confirmed (${status})`;
    case 'Shipped':
      return 'Shipped';
    case 'Ready for Pickup':
      return 'Ready for Pickup';
    case 'Delivered':
      return 'Delivered';
    case 'Cancelled':
      return 'Cancelled';
    default:
      return status;
  }
}

function getStatusBadgeStyle(status: OrderStatus): string {
  switch (status) {
    case 'Delivered':
      return 'bg-emerald-50 text-emerald-700 border-emerald-200';
    case 'Shipped':
    case 'Ready for Pickup':
      return 'bg-blue-50 text-blue-700 border-blue-200';
    case 'Paid':
    case 'Processing':
      return 'bg-pink-50 text-[#EC4899] border-pink-200';
    case 'Cancelled':
      return 'bg-rose-50 text-rose-700 border-rose-200';
    default:
      return 'bg-amber-50 text-amber-800 border-amber-200';
  }
}

function getProgressStageIndex(status: OrderStatus): number {
  switch (status) {
    case 'Awaiting Verification':
      return 0;
    case 'Paid':
    case 'Processing':
      return 1;
    case 'Shipped':
    case 'Ready for Pickup':
      return 2;
    case 'Delivered':
      return 3;
    case 'Cancelled':
      return -1;
    default:
      return 0;
  }
}

export const TrackOrderView: React.FC = () => {
  const { initialTrackingQuery, navigate, orders } = useStore();
  const [orderCode, setOrderCode] = useState(initialTrackingQuery || '');
  const [searching, setSearching] = useState(false);
  const [searched, setSearched] = useState(false);
  const [foundOrder, setFoundOrder] = useState<Order | null>(null);
  const [notFoundMessage, setNotFoundMessage] = useState('');

  const performSearch = async (rawInput: string) => {
    const cleanCode = rawInput.trim().replace(/^#+/, '').trim();
    if (!cleanCode) {
      setSearched(true);
      setFoundOrder(null);
      setNotFoundMessage('Order not found. Check the code from your email.');
      return;
    }

    setSearching(true);
    setSearched(true);
    setNotFoundMessage('');

    try {
      let matchedOrder: Order | null = null;

      // 1. Direct case-insensitive query on Supabase "orders" table by order_number
      const { data, error } = await supabase
        .from('orders')
        .select('*')
        .ilike('order_number', cleanCode)
        .limit(1);

      if (!error && Array.isArray(data) && data.length > 0) {
        matchedOrder = mapSupabaseRowToOrder(data[0] as SupabaseOrderRow);
      }

      // 2. Graceful fallback if order_number column differs or code is embedded in legacy rows
      if (!matchedOrder && (error === null || isColumnMissingError(error))) {
        const { data: recentRows, error: recentError } = await supabase
          .from('orders')
          .select('*')
          .order('created_at', { ascending: false })
          .limit(200);

        if (!recentError && Array.isArray(recentRows)) {
          const targetLower = cleanCode.toLowerCase();
          for (const rawRow of recentRows as SupabaseOrderRow[]) {
            const mapped = mapSupabaseRowToOrder(rawRow);
            if (
              mapped.orderNumber.trim().toLowerCase() === targetLower ||
              mapped.id.trim().toLowerCase() === targetLower
            ) {
              matchedOrder = mapped;
              break;
            }
          }
        }
      }

      // 3. Secondary fallback against in-memory loaded orders (if already fetched)
      if (!matchedOrder) {
        const targetLower = cleanCode.toLowerCase();
        const memMatch = orders.find(
          (o) =>
            o.orderNumber.trim().toLowerCase() === targetLower ||
            o.id.trim().toLowerCase() === targetLower
        );
        if (memMatch) {
          matchedOrder = memMatch;
        }
      }

      if (matchedOrder) {
        setFoundOrder(matchedOrder);
        setNotFoundMessage('');
      } else {
        setFoundOrder(null);
        setNotFoundMessage('Order not found. Check the code from your email.');
      }
    } catch {
      setFoundOrder(null);
      setNotFoundMessage('Order not found. Check the code from your email.');
    } finally {
      setSearching(false);
    }
  };

  useEffect(() => {
    if (initialTrackingQuery && initialTrackingQuery.trim()) {
      setOrderCode(initialTrackingQuery.trim());
      void performSearch(initialTrackingQuery.trim());
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialTrackingQuery]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void performSearch(orderCode);
  };

  const normalizedStatus = foundOrder ? normalizeOrderStatus(foundOrder.status) : null;
  const stageIndex = normalizedStatus ? getProgressStageIndex(normalizedStatus) : 0;
  const totalQuantity = foundOrder
    ? foundOrder.items.reduce((sum, item) => sum + Math.max(1, item.quantity), 0)
    : 0;

  return (
    <div className="min-h-[75vh] bg-gradient-to-b from-[#FFF1F2] via-white to-white py-8 sm:py-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-3xl mx-auto space-y-6">
        {/* Page Header & Search Card */}
        <section className="bg-white rounded-3xl border border-pink-100 shadow-sm p-5 sm:p-8">
          <div className="flex items-center gap-3 mb-4">
            <div className="w-11 h-11 rounded-2xl bg-[#0A0A0A] text-[#D4AF37] border border-[#D4AF37]/40 flex items-center justify-center shrink-0">
              <Truck className="w-5 h-5" />
            </div>
            <div>
              <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#0A0A0A]">
                Track Your Order
              </h1>
              <p className="text-xs sm:text-sm text-zinc-500 mt-0.5">
                Enter the order code from your confirmation email to check your order status and items.
              </p>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="mt-5 flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-[#9A7210] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={orderCode}
                onChange={(e) => setOrderCode(e.target.value)}
                placeholder="Enter order code e.g. GV-24C5E1"
                aria-label="Enter order code"
                autoComplete="off"
                className="w-full h-12 pl-11 pr-4 rounded-2xl border border-pink-200 bg-rose-50/30 text-sm font-mono font-semibold text-[#0A0A0A] placeholder:font-sans placeholder:font-normal placeholder:text-zinc-400 focus:outline-none focus:border-[#EC4899] focus:bg-white transition-colors"
              />
            </div>
            <button
              type="submit"
              disabled={searching}
              className="h-12 px-7 rounded-2xl bg-[#0A0A0A] hover:bg-zinc-800 text-[#D4AF37] font-semibold text-sm inline-flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60 shrink-0"
            >
              {searching ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Searching...</span>
                </>
              ) : (
                <>
                  <Search className="w-4 h-4" />
                  <span>Search</span>
                </>
              )}
            </button>
          </form>
        </section>

        {/* Not Found State */}
        {searched && !searching && notFoundMessage && (
          <section
            role="status"
            className="bg-white rounded-3xl border border-rose-200 p-6 sm:p-8 text-center space-y-3 shadow-sm"
          >
            <div className="w-12 h-12 rounded-2xl bg-rose-50 text-rose-600 mx-auto flex items-center justify-center">
              <XCircle className="w-6 h-6" />
            </div>
            <p className="text-sm sm:text-base font-semibold text-[#0A0A0A]">
              {notFoundMessage}
            </p>
            <p className="text-xs text-zinc-500">
              Double-check for any extra spaces or typos in the order code sent to your email.
            </p>
          </section>
        )}

        {/* Order Details Result */}
        {foundOrder && normalizedStatus && (
          <section className="bg-white rounded-3xl border border-[#D4AF37]/40 shadow-sm overflow-hidden">
            {/* Dark Luxury Summary Header */}
            <div className="bg-[#0A0A0A] text-white p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-[#D4AF37]/30">
              <div className="space-y-1">
                <p className="text-[11px] uppercase tracking-[0.2em] text-[#D4AF37] font-semibold">
                  Order Number
                </p>
                <p className="font-mono text-xl sm:text-2xl font-bold text-white">
                  {foundOrder.orderNumber}
                </p>
                <p className="text-xs text-zinc-400">
                  Placed on {formatDateTime(foundOrder.createdAt)}
                </p>
              </div>
              <div className="sm:text-right space-y-1.5">
                <span
                  className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-bold border ${getStatusBadgeStyle(
                    normalizedStatus
                  )}`}
                >
                  {normalizedStatus === 'Delivered' ? (
                    <CheckCircle2 className="w-3.5 h-3.5" />
                  ) : (
                    <Clock className="w-3.5 h-3.5" />
                  )}
                  <span>{getDisplayStatusLabel(normalizedStatus)}</span>
                </span>
                <p className="text-xs text-zinc-300">
                  Total:{' '}
                  <span className="font-bold text-base text-[#D4AF37] tabular-nums">
                    {formatNaira(foundOrder.total)}
                  </span>
                </p>
              </div>
            </div>

            <div className="p-5 sm:p-6 space-y-6">
              {/* Customer & Order Overview Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="rounded-2xl bg-rose-50/50 border border-pink-100 p-3.5">
                  <p className="text-[11px] uppercase tracking-wider text-zinc-500 font-semibold">
                    Customer Name
                  </p>
                  <p className="text-sm font-bold text-[#0A0A0A] mt-1 break-words">
                    {foundOrder.customerName}
                  </p>
                </div>
                <div className="rounded-2xl bg-rose-50/50 border border-pink-100 p-3.5">
                  <p className="text-[11px] uppercase tracking-wider text-zinc-500 font-semibold">
                    Order Date
                  </p>
                  <p className="text-sm font-bold text-[#0A0A0A] mt-1">
                    {formatDateTime(foundOrder.createdAt)}
                  </p>
                </div>
                <div className="rounded-2xl bg-rose-50/50 border border-pink-100 p-3.5">
                  <p className="text-[11px] uppercase tracking-wider text-zinc-500 font-semibold">
                    Total Amount
                  </p>
                  <p className="text-sm font-bold text-[#9A7210] mt-1 tabular-nums">
                    {formatNaira(foundOrder.total)}
                  </p>
                </div>
              </div>

              {/* Status Timeline */}
              {normalizedStatus !== 'Cancelled' && (
                <div className="rounded-2xl border border-pink-100 bg-white p-4">
                  <p className="text-xs font-bold uppercase tracking-wider text-zinc-500 mb-3">
                    Order Progress
                  </p>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    {[
                      { label: 'Awaiting Verification', idx: 0 },
                      { label: 'Confirmed', idx: 1 },
                      {
                        label:
                          normalizedStatus === 'Ready for Pickup' ? 'Ready for Pickup' : 'Shipped',
                        idx: 2,
                      },
                      { label: 'Delivered', idx: 3 },
                    ].map((step) => {
                      const done = stageIndex >= step.idx;
                      const current = stageIndex === step.idx;
                      return (
                        <div
                          key={step.label}
                          className={`rounded-xl px-3 py-2.5 border text-xs flex items-center gap-2 ${
                            current
                              ? 'bg-[#0A0A0A] text-[#D4AF37] border-[#D4AF37] font-bold'
                              : done
                              ? 'bg-emerald-50 text-emerald-800 border-emerald-200 font-semibold'
                              : 'bg-zinc-50 text-zinc-400 border-zinc-200'
                          }`}
                        >
                          <CheckCircle2
                            className={`w-4 h-4 shrink-0 ${
                              current
                                ? 'text-[#D4AF37]'
                                : done
                                ? 'text-emerald-600'
                                : 'text-zinc-300'
                            }`}
                          />
                          <span className="leading-tight">{step.label}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Full List of Products */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm sm:text-base font-bold text-[#0A0A0A] inline-flex items-center gap-2">
                    <Package className="w-4 h-4 text-[#EC4899]" />
                    <span>
                      Products in This Order ({totalQuantity}{' '}
                      {totalQuantity === 1 ? 'item' : 'items'})
                    </span>
                  </h2>
                </div>

                {foundOrder.items.length === 0 ? (
                  <div className="rounded-2xl border border-pink-100 bg-rose-50/30 p-4 text-xs text-zinc-500">
                    No item details were recorded on this order.
                  </div>
                ) : (
                  <div className="divide-y divide-pink-100 rounded-2xl border border-pink-100 overflow-hidden bg-white">
                    {foundOrder.items.map((item, idx) => {
                      const variantParts: string[] = [];
                      if (item.size && item.size.trim()) {
                        variantParts.push(`Size: ${item.size.trim()}`);
                      }
                      if (item.color && item.color.trim()) {
                        variantParts.push(`Variant: ${item.color.trim()}`);
                      }
                      return (
                        <div
                          key={`${item.productId || 'item'}-${idx}`}
                          className="p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 hover:bg-rose-50/30 transition-colors"
                        >
                          <div className="space-y-1 min-w-0">
                            <p className="text-sm font-bold text-[#0A0A0A] break-words">
                              {item.name}
                            </p>
                            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-zinc-600">
                              <span className="font-semibold text-[#0A0A0A] bg-rose-50 border border-pink-200 px-2 py-0.5 rounded-lg">
                                Qty: {item.quantity}
                              </span>
                              {variantParts.length > 0 && (
                                <span className="text-zinc-600">{variantParts.join(' · ')}</span>
                              )}
                              <span className="text-zinc-500 tabular-nums">
                                Unit Price: {formatNaira(item.price)}
                              </span>
                            </div>
                          </div>
                          <div className="sm:text-right shrink-0">
                            <p className="text-sm font-bold text-[#9A7210] tabular-nums">
                              {formatNaira(item.price * item.quantity)}
                            </p>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Order Totals Breakdown */}
                <div className="rounded-2xl bg-rose-50/40 border border-pink-100 p-4 space-y-1.5 text-xs sm:text-sm tabular-nums">
                  <div className="flex justify-between text-zinc-600">
                    <span>Subtotal</span>
                    <span>{formatNaira(foundOrder.subtotal)}</span>
                  </div>
                  <div className="flex justify-between text-zinc-600">
                    <span>Delivery Fee</span>
                    <span>{formatNaira(foundOrder.deliveryFee)}</span>
                  </div>
                  {Boolean(foundOrder.waybillFee) && (
                    <div className="flex justify-between text-zinc-600">
                      <span>Waybill Fee</span>
                      <span>{formatNaira(foundOrder.waybillFee || 0)}</span>
                    </div>
                  )}
                  <div className="flex justify-between font-bold text-base text-[#0A0A0A] pt-2 border-t border-pink-200/70">
                    <span>Total Amount</span>
                    <span className="text-[#9A7210]">{formatNaira(foundOrder.total)}</span>
                  </div>
                </div>
              </div>

              <div className="pt-2 flex flex-wrap items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => navigate('shop')}
                  className="min-h-[44px] px-5 rounded-2xl bg-[#EC4899] hover:bg-pink-600 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer"
                >
                  <ShoppingBag className="w-4 h-4" />
                  <span>Continue Shopping</span>
                </button>
              </div>
            </div>
          </section>
        )}
      </div>
    </div>
  );
};
