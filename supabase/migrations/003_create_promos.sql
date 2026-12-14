-- Run this SQL in your Supabase SQL Editor to create the promos table

CREATE TABLE IF NOT EXISTS public.promos (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  subtitle TEXT DEFAULT '',
  button_text TEXT DEFAULT 'Shop Now',
  button_link TEXT DEFAULT 'All',
  image_url TEXT DEFAULT '',
  starts_at TIMESTAMPTZ,
  ends_at TIMESTAMPTZ,
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

GRANT USAGE ON SCHEMA public TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.promos TO anon, authenticated;

ALTER TABLE public.promos ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'promos'
      AND policyname = 'Public read promos'
  ) THEN
    CREATE POLICY "Public read promos"
      ON public.promos
      FOR SELECT
      USING (true);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'promos'
      AND policyname = 'Allow manage promos'
  ) THEN
    CREATE POLICY "Allow manage promos"
      ON public.promos
      FOR ALL
      USING (true)
      WITH CHECK (true);
  END IF;
END $$;
