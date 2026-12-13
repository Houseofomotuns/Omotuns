import React, { useEffect, useState } from 'react';
import { collection, getDocs, getDocsFromServer } from 'firebase/firestore';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Copy,
  Database,
  Eye,
  EyeOff,
  RefreshCw,
  ShieldAlert,
  UploadCloud,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { db } from '../lib/firebase';
import {
  SUPABASE_ANON_KEY,
  SUPABASE_URL,
  createSupabaseClientWithConfig,
} from '../lib/supabase';
import { ADMIN_EMAIL } from '../types';
import { copyShareUrlToClipboard } from '../utils/share';

const STORAGE_URL_KEY = 'hoo_migrate_supabase_url';
const STORAGE_KEY_KEY = 'hoo_migrate_supabase_key';

const SUPABASE_SETUP_SQL = `-- Run once in Supabase Dashboard -> SQL Editor
CREATE TABLE IF NOT EXISTS public.products (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  price NUMERIC NOT NULL DEFAULT 0,
  description TEXT DEFAULT '',
  image_url TEXT DEFAULT '',
  images JSONB DEFAULT '[]'::jsonb,
  video_url TEXT DEFAULT '',
  category TEXT DEFAULT '',
  stock INTEGER DEFAULT 100,
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

GRANT USAGE ON SCHEMA public TO anon, authenticated;
GRANT SELECT ON public.products TO anon, authenticated;
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'products'
      AND policyname = 'Public read active products'
  ) THEN
    CREATE POLICY "Public read active products"
      ON public.products
      FOR SELECT
      USING (true);
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS public.orders (
  id TEXT PRIMARY KEY,
  customer_name TEXT NOT NULL DEFAULT '',
  phone TEXT DEFAULT '',
  items JSONB NOT NULL DEFAULT '[]'::jsonb,
  total NUMERIC NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'Ordered',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS public.reviews (
  id TEXT PRIMARY KEY,
  product_id TEXT NOT NULL DEFAULT '',
  user_id TEXT DEFAULT '',
  user_name TEXT NOT NULL DEFAULT 'Customer',
  rating INTEGER NOT NULL DEFAULT 5,
  comment TEXT DEFAULT '',
  verified_purchase BOOLEAN DEFAULT false,
  status TEXT NOT NULL DEFAULT 'published',
  admin_reply TEXT DEFAULT '',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

GRANT SELECT ON public.reviews TO anon, authenticated;
ALTER TABLE public.reviews ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'reviews'
      AND policyname = 'Public read published reviews'
  ) THEN
    CREATE POLICY "Public read published reviews"
      ON public.reviews
      FOR SELECT
      USING (status = 'published');
  END IF;
END $$;`;

function parseNumericPrice(rawPrice: unknown): number {
  if (typeof rawPrice === 'number') {
    return Number.isFinite(rawPrice) ? rawPrice : 0;
  }
  const cleaned = String(rawPrice ?? '').replace(/[^0-9.-]/g, '');
  const parsed = Number(cleaned);
  return cleaned && Number.isFinite(parsed) ? parsed : 0;
}

function parseNumericStock(rawStock: unknown): number {
  if (rawStock === null || rawStock === undefined || rawStock === '') {
    return 100;
  }
  const parsed =
    typeof rawStock === 'number'
      ? rawStock
      : Number(String(rawStock).replace(/[^0-9.-]/g, ''));
  return Number.isFinite(parsed) ? Math.max(0, Math.round(parsed)) : 100;
}

function parseFirestoreTimestampToIso(val: unknown): string {
  if (!val) return new Date().toISOString();
  if (typeof val === 'string') {
    const ms = Date.parse(val);
    return Number.isFinite(ms) ? new Date(ms).toISOString() : new Date().toISOString();
  }
  if (
    typeof val === 'object' &&
    val !== null &&
    'toDate' in val &&
    typeof (val as { toDate: () => Date }).toDate === 'function'
  ) {
    try {
      return (val as { toDate: () => Date }).toDate().toISOString();
    } catch {
      return new Date().toISOString();
    }
  }
  if (
    typeof val === 'object' &&
    val !== null &&
    'seconds' in val &&
    typeof (val as { seconds: number }).seconds === 'number'
  ) {
    return new Date((val as { seconds: number }).seconds * 1000).toISOString();
  }
  return new Date().toISOString();
}

interface FailedMigrationItem {
  collectionName: 'products' | 'orders' | 'reviews';
  id: string;
  name: string;
  error: string;
}

interface VerifyCounts {
  firestoreProducts: number;
  supabaseProducts: number | null;
  firestoreOrders: number;
  supabaseOrders: number | null;
  firestoreReviews: number;
  supabaseReviews: number | null;
  notes: string[];
  checkedAt: string;
}

export const AdminMigrateView: React.FC = () => {
  const { isAdmin, authLoading, user, navigate, showToast } = useStore();

  const [supabaseUrl, setSupabaseUrl] = useState<string>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_URL_KEY);
      return saved && saved.trim() ? saved : SUPABASE_URL;
    } catch {
      return SUPABASE_URL;
    }
  });
  const [supabaseKey, setSupabaseKey] = useState<string>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_KEY);
      return saved && saved.trim() ? saved : SUPABASE_ANON_KEY;
    } catch {
      return SUPABASE_ANON_KEY;
    }
  });
  const [showKey, setShowKey] = useState(false);
  const [showSql, setShowSql] = useState(false);

  const [migrating, setMigrating] = useState(false);
  const [progressCurrent, setProgressCurrent] = useState(0);
  const [progressTotal, setProgressTotal] = useState(0);
  const [statusMessage, setStatusMessage] = useState<string>('');
  const [completionSummary, setCompletionSummary] = useState<string>('');
  const [failures, setFailures] = useState<FailedMigrationItem[]>([]);

  const [verifying, setVerifying] = useState(false);
  const [verifyResult, setVerifyResult] = useState<VerifyCounts | null>(null);
  const [verifyError, setVerifyError] = useState<string>('');

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_URL_KEY, supabaseUrl);
    } catch {
      // ignore storage errors
    }
  }, [supabaseUrl]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_KEY, supabaseKey);
    } catch {
      // ignore storage errors
    }
  }, [supabaseKey]);

  if (authLoading) {
    return (
      <div className="max-w-lg mx-auto px-4 py-16 pb-24 text-center">
        <div className="bg-white rounded-3xl border border-pink-100 p-8 shadow-sm space-y-3">
          <RefreshCw className="w-6 h-6 text-[#EC4899] animate-spin mx-auto" />
          <p className="text-sm font-medium text-zinc-600">Verifying admin session...</p>
        </div>
      </div>
    );
  }

  // Strict Admin Gate (hidden page, only admin can see or run)
  if (!isAdmin) {
    return (
      <div className="max-w-lg mx-auto px-4 py-16 pb-24 text-center">
        <div className="bg-white rounded-3xl border border-pink-100 p-8 shadow-sm space-y-4">
          <div className="w-14 h-14 rounded-full bg-rose-50 text-pink-600 flex items-center justify-center mx-auto">
            <ShieldAlert className="w-7 h-7" />
          </div>
          <h1 className="font-display text-2xl font-semibold text-zinc-950">Admin Access Restricted</h1>
          <p className="text-sm text-zinc-600">
            This migration tool is hidden and reserved strictly for the store owner account (
            <strong>{ADMIN_EMAIL}</strong>).
            {user ? ` Currently signed in as ${user.email}.` : ''}
          </p>
          <button
            type="button"
            onClick={() => navigate('account')}
            className="min-h-[46px] px-6 py-3 rounded-xl bg-[#EC4899] text-white text-sm font-semibold hover:bg-pink-600 cursor-pointer"
          >
            Sign In as Store Owner
          </button>
        </div>
      </div>
    );
  }

  const buildSupabaseClient = () => {
    const cleanUrl = supabaseUrl.trim().replace(/\/+$/, '');
    const cleanKey = supabaseKey.trim();
    if (!cleanUrl || !/^https:\/\/[a-z0-9.-]+/i.test(cleanUrl)) {
      showToast('Enter a valid Supabase URL starting with https://', 'error');
      return null;
    }
    if (!cleanKey) {
      showToast('Enter your Supabase Service Role Key (or Anon Key)', 'error');
      return null;
    }
    return createSupabaseClientWithConfig(cleanUrl, cleanKey);
  };

  // Always read live from Firestore — NEVER reads products/orders/reviews from localStorage
  const fetchFirestoreCollection = async (colName: 'products' | 'orders' | 'reviews') => {
    const colRef = collection(db, colName);
    try {
      return await getDocsFromServer(colRef);
    } catch {
      return await getDocs(colRef);
    }
  };

  const handleMigrateAll = async () => {
    if (migrating || verifying) return;
    const supabase = buildSupabaseClient();
    if (!supabase) return;

    setMigrating(true);
    setFailures([]);
    setVerifyResult(null);
    setVerifyError('');
    setCompletionSummary('');
    setProgressCurrent(0);
    setProgressTotal(0);
    setStatusMessage('Reading products, orders, and reviews from Firestore...');

    try {
      const [productsSnap, ordersSnap, reviewsSnap] = await Promise.all([
        fetchFirestoreCollection('products'),
        fetchFirestoreCollection('orders'),
        fetchFirestoreCollection('reviews').catch(() => null),
      ]);

      const productDocs = productsSnap.docs;
      const orderDocs = ordersSnap.docs;
      const reviewDocs = reviewsSnap ? reviewsSnap.docs : [];

      const combinedTotal = productDocs.length + orderDocs.length + reviewDocs.length;
      setProgressTotal(combinedTotal);

      if (combinedTotal === 0) {
        setStatusMessage('DONE - 0 docs found in Firestore');
        setCompletionSummary('Migrated 0 Products, 0 Orders');
        showToast('No documents found in Firestore', 'info');
        return;
      }

      const failedList: FailedMigrationItem[] = [];
      let succeededProducts = 0;
      let succeededOrders = 0;
      let succeededReviews = 0;
      let processedOverall = 0;

      // 1. Migrate Firestore 'products' -> Supabase 'products'
      for (let i = 0; i < productDocs.length; i++) {
        const d = productDocs[i];
        const raw = d.data() as Record<string, unknown>;
        const productName = String(raw.name || raw.title || 'Untitled Product');
        const imagesArr = Array.isArray(raw.images)
          ? raw.images.filter((item): item is string => typeof item === 'string' && item.length > 0)
          : [];

        const productPayload = {
          id: d.id,
          name: productName,
          price: parseNumericPrice(raw.price),
          description: String(raw.description || ''),
          image_url: String(raw.image_url || raw.image || imagesArr[0] || ''),
          images: imagesArr,
          video_url: String(raw.video_url || raw.videoUrl || ''),
          category: String(raw.category || ''),
          stock: parseNumericStock(raw.stock),
          is_active: true,
        };

        try {
          const { error } = await supabase
            .from('products')
            .upsert(productPayload, { onConflict: 'id' });

          if (error) {
            failedList.push({
              collectionName: 'products',
              id: d.id,
              name: productName,
              error: error.message || 'Upsert rejected by Supabase',
            });
          } else {
            succeededProducts += 1;
          }
        } catch (err) {
          failedList.push({
            collectionName: 'products',
            id: d.id,
            name: productName,
            error: err instanceof Error ? err.message : 'Network error during upsert',
          });
        }

        processedOverall += 1;
        setProgressCurrent(processedOverall);
        setFailures([...failedList]);
        setStatusMessage(`Migrating ${i + 1} / ${productDocs.length}...`);
      }

      // 2. Migrate Firestore 'orders' -> Supabase 'orders'
      for (let i = 0; i < orderDocs.length; i++) {
        const d = orderDocs[i];
        const raw = d.data() as Record<string, unknown>;
        const customerName = String(
          raw.customerName || raw.customer_name || raw.recipientName || 'Customer'
        );
        const orderPayload = {
          id: d.id,
          customer_name: customerName,
          phone: String(raw.customerPhone || raw.phone || raw.recipientPhone || ''),
          items: Array.isArray(raw.items) ? raw.items : [],
          total: parseNumericPrice(raw.total),
          status: String(raw.status || 'Ordered'),
          created_at: parseFirestoreTimestampToIso(raw.createdAt ?? raw.created_at),
        };

        try {
          const { error } = await supabase
            .from('orders')
            .upsert(orderPayload, { onConflict: 'id' });

          if (error) {
            failedList.push({
              collectionName: 'orders',
              id: d.id,
              name: String(raw.orderNumber || customerName),
              error: error.message || 'Upsert rejected by Supabase',
            });
          } else {
            succeededOrders += 1;
          }
        } catch (err) {
          failedList.push({
            collectionName: 'orders',
            id: d.id,
            name: String(raw.orderNumber || customerName),
            error: err instanceof Error ? err.message : 'Network error during upsert',
          });
        }

        processedOverall += 1;
        setProgressCurrent(processedOverall);
        setFailures([...failedList]);
        setStatusMessage(`Migrating Orders ${i + 1} / ${orderDocs.length}...`);
      }

      // 3. Migrate Firestore 'reviews' -> Supabase 'reviews' (if any exist)
      for (let i = 0; i < reviewDocs.length; i++) {
        const d = reviewDocs[i];
        const raw = d.data() as Record<string, unknown>;
        const userName = String(raw.userName || raw.user_name || 'Customer');
        const reviewPayload = {
          id: d.id,
          product_id: String(raw.productId || raw.product_id || ''),
          user_id: String(raw.userId || raw.user_id || ''),
          user_name: userName,
          rating: Math.max(1, Math.min(5, Math.round(Number(raw.rating) || 5))),
          comment: String(raw.comment || ''),
          verified_purchase: Boolean(raw.verifiedPurchase ?? raw.verified_purchase ?? false),
          status: String(raw.status || 'published'),
          admin_reply: String(raw.adminReply || raw.admin_reply || ''),
          created_at: parseFirestoreTimestampToIso(raw.createdAt ?? raw.created_at),
        };

        try {
          const { error } = await supabase
            .from('reviews')
            .upsert(reviewPayload, { onConflict: 'id' });

          if (error) {
            failedList.push({
              collectionName: 'reviews',
              id: d.id,
              name: `${userName} (${String(raw.productId || d.id)})`,
              error: error.message || 'Upsert rejected by Supabase',
            });
          } else {
            succeededReviews += 1;
          }
        } catch (err) {
          failedList.push({
            collectionName: 'reviews',
            id: d.id,
            name: `${userName} (${d.id})`,
            error: err instanceof Error ? err.message : 'Network error during upsert',
          });
        }

        processedOverall += 1;
        setProgressCurrent(processedOverall);
        setFailures([...failedList]);
        setStatusMessage(`Migrating Reviews ${i + 1} / ${reviewDocs.length}...`);
      }

      const reviewsSuffix = reviewDocs.length > 0 ? `, ${succeededReviews} Reviews` : '';
      const summaryText = `Migrated ${succeededProducts} Products, ${succeededOrders} Orders${reviewsSuffix}`;
      setCompletionSummary(summaryText);

      if (failedList.length === 0) {
        setStatusMessage(`DONE - ${summaryText}`);
        showToast(summaryText, 'success');
      } else {
        setStatusMessage(`DONE - ${summaryText} (${failedList.length} failed)`);
        showToast(`${summaryText} (${failedList.length} failed)`, 'error');
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to read Firestore data.';
      setStatusMessage(`Migration stopped: ${message}`);
      showToast(message, 'error');
    } finally {
      setMigrating(false);
    }
  };

  const fetchSupabaseCount = async (
    supabase: ReturnType<typeof createSupabaseClientWithConfig>,
    table: 'products' | 'orders' | 'reviews'
  ): Promise<{ count: number | null; note?: string }> => {
    const { count, error, data } = await supabase
      .from(table)
      .select('id', { count: 'exact' });
    if (error) {
      return { count: null, note: `${table}: ${error.message}` };
    }
    const resolved = typeof count === 'number' ? count : Array.isArray(data) ? data.length : 0;
    return { count: resolved };
  };

  const handleVerify = async () => {
    if (migrating || verifying) return;
    const supabase = buildSupabaseClient();
    if (!supabase) return;

    setVerifying(true);
    setVerifyError('');
    try {
      const [fsProducts, fsOrders, fsReviews, sbProducts, sbOrders, sbReviews] = await Promise.all([
        fetchFirestoreCollection('products'),
        fetchFirestoreCollection('orders'),
        fetchFirestoreCollection('reviews').catch(() => null),
        fetchSupabaseCount(supabase, 'products'),
        fetchSupabaseCount(supabase, 'orders'),
        fetchSupabaseCount(supabase, 'reviews'),
      ]);

      const notes = [sbProducts.note, sbOrders.note, sbReviews.note].filter(
        (n): n is string => Boolean(n)
      );

      const nextResult: VerifyCounts = {
        firestoreProducts: fsProducts.docs.length,
        supabaseProducts: sbProducts.count,
        firestoreOrders: fsOrders.docs.length,
        supabaseOrders: sbOrders.count,
        firestoreReviews: fsReviews ? fsReviews.docs.length : 0,
        supabaseReviews: sbReviews.count,
        notes,
        checkedAt: new Date().toLocaleTimeString('en-NG'),
      };
      setVerifyResult(nextResult);
      showToast(
        `Firestore (${nextResult.firestoreProducts}P / ${nextResult.firestoreOrders}O) · Supabase (${nextResult.supabaseProducts ?? '?'}P / ${nextResult.supabaseOrders ?? '?'}O)`,
        'info'
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Verification failed.';
      setVerifyError(msg);
      showToast(msg, 'error');
    } finally {
      setVerifying(false);
    }
  };

  const handleCopySql = async () => {
    const ok = await copyShareUrlToClipboard(SUPABASE_SETUP_SQL);
    if (ok) {
      showToast('SQL copied — paste in Supabase SQL Editor', 'success');
    } else {
      showToast('Could not copy SQL', 'error');
    }
  };

  const progressPct =
    progressTotal > 0 ? Math.min(100, Math.round((progressCurrent / progressTotal) * 100)) : 0;

  const allCountsMatch =
    verifyResult !== null &&
    verifyResult.supabaseProducts === verifyResult.firestoreProducts &&
    verifyResult.supabaseOrders === verifyResult.firestoreOrders &&
    (verifyResult.firestoreReviews === 0 ||
      verifyResult.supabaseReviews === verifyResult.firestoreReviews);

  return (
    <div className="max-w-2xl mx-auto px-4 py-6 sm:py-10 pb-24 space-y-5">
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => navigate('admin')}
          className="min-h-[44px] inline-flex items-center gap-2 text-xs sm:text-sm font-semibold text-zinc-600 hover:text-[#EC4899] cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Admin</span>
        </button>
        <span className="text-xs font-semibold text-[#9A7210] tabular-nums">
          Firestore &amp; local backup preserved
        </span>
      </div>

      <section className="bg-white rounded-3xl border border-pink-200 p-5 sm:p-7 space-y-5 shadow-xs">
        <div className="space-y-1">
          <h1 className="font-display text-2xl font-semibold text-zinc-950">
            Migrate Firestore to Supabase
          </h1>
          <p className="text-xs sm:text-sm text-zinc-600 leading-relaxed">
            Reads directly from live Firestore collections (<strong>products</strong>,{' '}
            <strong>orders</strong>, <strong>reviews</strong>) — never empty localStorage — and
            upserts everything to Supabase. Existing Firestore and local phone data stay untouched.
          </p>
        </div>

        {/* Step 1: SQL Setup for products, orders, reviews */}
        <div className="rounded-2xl border border-pink-100 bg-rose-50/50 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-xs font-bold text-zinc-900">
                Step 1: Create Supabase Tables (SQL)
              </p>
              <p className="text-[11px] text-zinc-600">
                Ensures <code>products</code>, <code>orders</code>, and <code>reviews</code> tables
                exist in Supabase SQL Editor.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void handleCopySql()}
                className="min-h-[40px] px-3 rounded-xl bg-white border border-pink-200 text-xs font-semibold text-[#EC4899] hover:bg-pink-50 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>Copy SQL</span>
              </button>
              <button
                type="button"
                onClick={() => setShowSql((s) => !s)}
                className="min-h-[40px] px-3 rounded-xl bg-[#0A0A0A] text-[#D4AF37] text-xs font-semibold cursor-pointer"
              >
                {showSql ? 'Hide SQL' : 'View SQL'}
              </button>
            </div>
          </div>

          {showSql && (
            <pre className="p-3 rounded-xl bg-[#0A0A0A] text-zinc-100 text-[11px] font-mono overflow-x-auto leading-relaxed">
              {SUPABASE_SETUP_SQL}
            </pre>
          )}
        </div>

        {/* Credentials Inputs (Pre-filled from app config, saved in localStorage) */}
        <div className="space-y-4">
          <div>
            <label htmlFor="migrate-sb-url" className="block text-xs font-semibold text-zinc-800 mb-1.5">
              Supabase Project URL *
            </label>
            <input
              id="migrate-sb-url"
              type="url"
              inputMode="url"
              autoCapitalize="none"
              autoCorrect="off"
              value={supabaseUrl}
              onChange={(e) => setSupabaseUrl(e.target.value)}
              placeholder="https://YOUR-PROJECT.supabase.co"
              className="w-full min-h-[48px] px-3.5 rounded-xl border border-pink-200 text-base sm:text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#EC4899]/40 focus:border-[#EC4899]"
            />
          </div>

          <div>
            <label htmlFor="migrate-sb-key" className="block text-xs font-semibold text-zinc-800 mb-1.5">
              Supabase SERVICE ROLE KEY (or ANON KEY if RLS allows insert) *
            </label>
            <div className="relative flex items-center">
              <input
                id="migrate-sb-key"
                type={showKey ? 'text' : 'password'}
                autoCapitalize="none"
                autoCorrect="off"
                value={supabaseKey}
                onChange={(e) => setSupabaseKey(e.target.value)}
                placeholder="Paste Service Role Key (for orders & RLS bypass)"
                className="w-full min-h-[48px] pl-3.5 pr-12 rounded-xl border border-pink-200 text-base sm:text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#EC4899]/40 focus:border-[#EC4899]"
              />
              <button
                type="button"
                onClick={() => setShowKey((s) => !s)}
                aria-label={showKey ? 'Hide key' : 'Show key'}
                className="absolute right-1.5 min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-zinc-500 hover:text-zinc-900 cursor-pointer"
              >
                {showKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
            <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-zinc-500">
              <span>
                Pre-filled with your app config. Paste your <strong>Service Role Key</strong> if RLS blocks writes on products or orders.
              </span>
              {(supabaseUrl !== SUPABASE_URL || supabaseKey !== SUPABASE_ANON_KEY) && (
                <button
                  type="button"
                  onClick={() => {
                    setSupabaseUrl(SUPABASE_URL);
                    setSupabaseKey(SUPABASE_ANON_KEY);
                    showToast('Reset to app Supabase config', 'info');
                  }}
                  className="font-semibold text-[#EC4899] hover:underline cursor-pointer"
                >
                  Reset to App Config
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
          <button
            type="button"
            disabled={migrating || verifying}
            onClick={() => void handleMigrateAll()}
            className="sm:col-span-2 min-h-[52px] px-5 rounded-xl bg-[#EC4899] text-white text-sm font-bold hover:bg-pink-600 disabled:opacity-60 transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <UploadCloud className={`w-5 h-5 shrink-0 ${migrating ? 'animate-pulse' : ''}`} />
            <span>{migrating ? 'MIGRATING...' : 'MIGRATE ALL FROM FIRESTORE TO SUPABASE'}</span>
          </button>

          <button
            type="button"
            disabled={migrating || verifying}
            onClick={() => void handleVerify()}
            className="min-h-[52px] px-5 rounded-xl bg-[#0A0A0A] text-[#D4AF37] border border-[#D4AF37]/60 text-sm font-bold hover:bg-zinc-900 disabled:opacity-60 transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 shrink-0 ${verifying ? 'animate-spin' : ''}`} />
            <span>{verifying ? 'CHECKING...' : 'VERIFY'}</span>
          </button>
        </div>

        {/* Live Progress & Completion Banner */}
        {(statusMessage || progressTotal > 0) && (
          <div className="rounded-2xl border border-pink-200 bg-rose-50/40 p-4 space-y-2.5">
            <div className="flex items-center justify-between gap-2 text-xs sm:text-sm font-bold text-zinc-900">
              <span className="inline-flex items-center gap-2">
                {statusMessage.startsWith('DONE') && failures.length === 0 ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                ) : failures.length > 0 && statusMessage.startsWith('DONE') ? (
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                ) : (
                  <Database className="w-4 h-4 text-[#EC4899] shrink-0" />
                )}
                <span className="tabular-nums">{statusMessage}</span>
              </span>
              {progressTotal > 0 && (
                <span className="font-mono text-xs text-zinc-600 tabular-nums">{progressPct}%</span>
              )}
            </div>

            {progressTotal > 0 && (
              <div className="w-full h-2.5 rounded-full bg-pink-100 overflow-hidden">
                <div
                  className="h-full bg-[#EC4899] transition-all duration-200"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            )}

            {completionSummary && (
              <p className="text-xs font-semibold text-emerald-800 pt-0.5 tabular-nums">
                {completionSummary}
              </p>
            )}
          </div>
        )}

        {/* Failed Items List */}
        {failures.length > 0 && (
          <div className="rounded-2xl border border-rose-200 bg-rose-50 p-4 space-y-2.5">
            <p className="text-xs font-bold text-rose-800 inline-flex items-center gap-1.5">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span className="tabular-nums">Failed Items ({failures.length})</span>
            </p>
            {failures.some((f) => /permission denied|row-level security|42501|unauthorized|pgrst205|schema cache/i.test(f.error)) && (
              <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 text-xs text-amber-900 leading-relaxed space-y-1">
                <p>
                  <strong>Action needed in Supabase:</strong>
                </p>
                <p>
                  • If a table is missing (<code>PGRST205</code>), tap <strong>Copy SQL</strong> above and run it in Supabase SQL Editor.
                </p>
                <p>
                  • If writes are blocked by RLS (<code>42501</code>), paste your Supabase <strong>Service Role Key</strong> in the Key field above and tap Migrate again.
                </p>
              </div>
            )}
            <div className="max-h-56 overflow-y-auto space-y-2">
              {failures.map((item) => (
                <div
                  key={`${item.collectionName}-${item.id}`}
                  className="rounded-xl bg-white border border-rose-200 p-2.5 text-xs space-y-0.5"
                >
                  <p className="font-semibold text-zinc-900">
                    [{item.collectionName}] {item.name}{' '}
                    <span className="font-mono text-[11px] text-zinc-500">({item.id})</span>
                  </p>
                  <p className="text-rose-700 break-words">{item.error}</p>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Verify Results */}
        {verifyError && (
          <div className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-xs font-semibold text-rose-700 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{verifyError}</span>
          </div>
        )}

        {verifyResult && (
          <div className="rounded-2xl border border-[#D4AF37]/40 bg-[#FFF1F2]/60 p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-zinc-900">Verification Comparison</span>
              <span className="text-[11px] text-zinc-500 tabular-nums">
                Checked {verifyResult.checkedAt}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="rounded-xl bg-white border border-pink-100 p-3">
                <p className="text-[11px] font-medium text-zinc-500">Products (FS / SB)</p>
                <p className="text-xl font-bold text-zinc-950 tabular-nums mt-0.5">
                  {verifyResult.firestoreProducts}{' '}
                  <span className="text-zinc-400 font-normal">/</span>{' '}
                  <span className="text-[#9A7210]">{verifyResult.supabaseProducts ?? 'Err'}</span>
                </p>
              </div>
              <div className="rounded-xl bg-white border border-pink-100 p-3">
                <p className="text-[11px] font-medium text-zinc-500">Orders (FS / SB)</p>
                <p className="text-xl font-bold text-zinc-950 tabular-nums mt-0.5">
                  {verifyResult.firestoreOrders}{' '}
                  <span className="text-zinc-400 font-normal">/</span>{' '}
                  <span className="text-[#9A7210]">{verifyResult.supabaseOrders ?? 'Err'}</span>
                </p>
              </div>
              <div className="rounded-xl bg-white border border-pink-100 p-3">
                <p className="text-[11px] font-medium text-zinc-500">Reviews (FS / SB)</p>
                <p className="text-xl font-bold text-zinc-950 tabular-nums mt-0.5">
                  {verifyResult.firestoreReviews}{' '}
                  <span className="text-zinc-400 font-normal">/</span>{' '}
                  <span className="text-[#9A7210]">{verifyResult.supabaseReviews ?? 'Err'}</span>
                </p>
              </div>
            </div>

            {verifyResult.notes.length > 0 && (
              <div className="rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 text-[11px] text-amber-900 space-y-0.5">
                {verifyResult.notes.map((n) => (
                  <p key={n}>{n}</p>
                ))}
              </div>
            )}

            <div
              className={`rounded-xl px-3.5 py-2.5 text-xs font-semibold flex items-center gap-2 ${
                allCountsMatch
                  ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                  : 'bg-amber-50 text-amber-800 border border-amber-200'
              }`}
            >
              {allCountsMatch ? (
                <>
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>Supabase counts match Firestore exactly.</span>
                </>
              ) : (
                <>
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>
                    Counts do not match yet. Make sure tables exist and run migration with your Service Role Key.
                  </span>
                </>
              )}
            </div>
          </div>
        )}
      </section>
    </div>
  );
};
