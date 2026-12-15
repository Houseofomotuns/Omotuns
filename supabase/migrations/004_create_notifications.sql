-- Notifications table for real-time Admin order alerts
CREATE TABLE IF NOT EXISTS public.notifications (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  title TEXT NOT NULL DEFAULT 'New Order',
  message TEXT NOT NULL DEFAULT '',
  type TEXT NOT NULL DEFAULT 'new_order',
  order_id TEXT NOT NULL DEFAULT '',
  is_read BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

GRANT USAGE ON SCHEMA public TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.notifications TO anon, authenticated;

ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'notifications'
      AND policyname = 'Allow read notifications'
  ) THEN
    CREATE POLICY "Allow read notifications"
      ON public.notifications
      FOR SELECT
      USING (true);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'notifications'
      AND policyname = 'Allow insert notifications'
  ) THEN
    CREATE POLICY "Allow insert notifications"
      ON public.notifications
      FOR INSERT
      WITH CHECK (true);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'notifications'
      AND policyname = 'Allow update notifications'
  ) THEN
    CREATE POLICY "Allow update notifications"
      ON public.notifications
      FOR UPDATE
      USING (true)
      WITH CHECK (true);
  END IF;
END $$;
