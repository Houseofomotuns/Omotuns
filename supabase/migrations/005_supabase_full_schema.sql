-- Full Supabase schema for House of Omotuns (orders, reviews, settings, categories, banners, user_profiles, products)

-- 1. Extend products table if categories column missing
ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS categories TEXT[] DEFAULT '{}';

-- 2. Extend orders table with complete checkout, receipt, payment & tracking columns
ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS order_number TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS user_id TEXT DEFAULT 'guest',
  ADD COLUMN IF NOT EXISTS customer_email TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS customer_phone TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS customer_address TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS address TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS city TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS state TEXT DEFAULT 'Lagos',
  ADD COLUMN IF NOT EXISTS delivery_method TEXT DEFAULT 'Door Delivery',
  ADD COLUMN IF NOT EXISTS payment_method TEXT DEFAULT 'Bank Transfer',
  ADD COLUMN IF NOT EXISTS payment_status TEXT DEFAULT 'Awaiting Verification',
  ADD COLUMN IF NOT EXISTS paid_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS subtotal NUMERIC DEFAULT 0,
  ADD COLUMN IF NOT EXISTS delivery_fee NUMERIC DEFAULT 0,
  ADD COLUMN IF NOT EXISTS waybill_fee NUMERIC DEFAULT 0,
  ADD COLUMN IF NOT EXISTS recipient_is_me BOOLEAN DEFAULT true,
  ADD COLUMN IF NOT EXISTS recipient_name TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS recipient_phone TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS order_note TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS receipt_image TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS payment_rejection_reason TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS stock_state TEXT DEFAULT 'deducted',
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT NOW();

GRANT USAGE ON SCHEMA public TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.orders TO anon, authenticated;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'orders' AND policyname = 'Allow public read orders') THEN
    CREATE POLICY "Allow public read orders" ON public.orders FOR SELECT USING (true);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'orders' AND policyname = 'Allow public insert orders') THEN
    CREATE POLICY "Allow public insert orders" ON public.orders FOR INSERT WITH CHECK (true);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'orders' AND policyname = 'Allow public update orders') THEN
    CREATE POLICY "Allow public update orders" ON public.orders FOR UPDATE USING (true) WITH CHECK (true);
  END IF;
END $$;

-- 3. Reviews policies
GRANT SELECT, INSERT, UPDATE, DELETE ON public.reviews TO anon, authenticated;
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'reviews' AND policyname = 'Allow public insert reviews') THEN
    CREATE POLICY "Allow public insert reviews" ON public.reviews FOR INSERT WITH CHECK (true);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'reviews' AND policyname = 'Allow public update reviews') THEN
    CREATE POLICY "Allow public update reviews" ON public.reviews FOR UPDATE USING (true) WITH CHECK (true);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'reviews' AND policyname = 'Allow public delete reviews') THEN
    CREATE POLICY "Allow public delete reviews" ON public.reviews FOR DELETE USING (true);
  END IF;
END $$;

-- 4. Products write policies for storefront admin
GRANT SELECT, INSERT, UPDATE, DELETE ON public.products TO anon, authenticated;
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'products' AND policyname = 'Allow public write products') THEN
    CREATE POLICY "Allow public write products" ON public.products FOR ALL USING (true) WITH CHECK (true);
  END IF;
END $$;

-- 5. Store settings table (includes admin_email defaulting to houseofomotuns@gmail.com; no API secrets here)
CREATE TABLE IF NOT EXISTS public.settings (
  id TEXT PRIMARY KEY DEFAULT 'storeConfig',
  store_name TEXT NOT NULL DEFAULT 'House of Omotuns',
  slogan TEXT NOT NULL DEFAULT 'Shop Smart... Live Stylish...',
  contact_email TEXT NOT NULL DEFAULT 'houseofomotuns@gmail.com',
  admin_email TEXT NOT NULL DEFAULT 'houseofomotuns@gmail.com',
  whatsapp_number TEXT NOT NULL DEFAULT '+2348026664757',
  instagram_handle TEXT NOT NULL DEFAULT '@houseofomotuns',
  tiktok_handle TEXT NOT NULL DEFAULT '@houseofomotuns',
  free_delivery_threshold NUMERIC NOT NULL DEFAULT 200000,
  lagos_delivery_fee NUMERIC NOT NULL DEFAULT 3000,
  interstate_delivery_fee NUMERIC NOT NULL DEFAULT 5500,
  pickup_address TEXT NOT NULL DEFAULT 'No. 10, Oke Street, Ahmadiyah Bus-Stop, Ojokoro LCDA, Lagos State',
  bank_name TEXT NOT NULL DEFAULT 'MONIEPOINT',
  bank_account_name TEXT NOT NULL DEFAULT 'OMOTUNS BEAUTY WORLD',
  bank_account_number TEXT NOT NULL DEFAULT '5362806791',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO public.settings (id, admin_email, contact_email)
VALUES ('storeConfig', 'houseofomotuns@gmail.com', 'houseofomotuns@gmail.com')
ON CONFLICT (id) DO NOTHING;

GRANT SELECT, INSERT, UPDATE ON public.settings TO anon, authenticated;
ALTER TABLE public.settings ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'settings' AND policyname = 'Allow read settings') THEN
    CREATE POLICY "Allow read settings" ON public.settings FOR SELECT USING (true);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'settings' AND policyname = 'Allow write settings') THEN
    CREATE POLICY "Allow write settings" ON public.settings FOR ALL USING (true) WITH CHECK (true);
  END IF;
END $$;

-- 6. Categories table
CREATE TABLE IF NOT EXISTS public.categories (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  slug TEXT NOT NULL,
  image TEXT DEFAULT '',
  description TEXT DEFAULT '',
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_visible BOOLEAN NOT NULL DEFAULT true,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.categories TO anon, authenticated;
ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'categories' AND policyname = 'Allow all categories') THEN
    CREATE POLICY "Allow all categories" ON public.categories FOR ALL USING (true) WITH CHECK (true);
  END IF;
END $$;

-- 7. Hero Banners table
CREATE TABLE IF NOT EXISTS public.banners (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL DEFAULT '',
  subtitle TEXT DEFAULT '',
  cta_text TEXT NOT NULL DEFAULT 'Shop Now',
  image TEXT DEFAULT '',
  flash_sale_end_at TEXT DEFAULT '',
  is_active BOOLEAN NOT NULL DEFAULT true,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.banners TO anon, authenticated;
ALTER TABLE public.banners ENABLE ROW LEVEL SECURITY;
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'banners' AND policyname = 'Allow all banners') THEN
    CREATE POLICY "Allow all banners" ON public.banners FOR ALL USING (true) WITH CHECK (true);
  END IF;
END $$;

-- 8. User profiles, cart & wishlist table
CREATE TABLE IF NOT EXISTS public.user_profiles (
  uid TEXT PRIMARY KEY,
  email TEXT NOT NULL DEFAULT '',
  display_name TEXT NOT NULL DEFAULT '',
  phone TEXT DEFAULT '',
  default_address TEXT DEFAULT '',
  default_city TEXT DEFAULT '',
  default_state TEXT DEFAULT 'Lagos',
  role TEXT NOT NULL DEFAULT 'customer',
  cart_items JSONB NOT NULL DEFAULT '[]'::jsonb,
  wishlist_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

GRANT SELECT, INSERT, UPDATE ON public.user_profiles TO anon, authenticated;
ALTER TABLE public.user_profiles ENABLE ROW LEVEL SECURITY;
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'user_profiles' AND policyname = 'Allow all user_profiles') THEN
    CREATE POLICY "Allow all user_profiles" ON public.user_profiles FOR ALL USING (true) WITH CHECK (true);
  END IF;
END $$;
