-- Run this SQL in your Supabase SQL Editor before migrating orders and reviews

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

GRANT USAGE ON SCHEMA public TO anon, authenticated;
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
END $$;
