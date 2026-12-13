import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const env = (import.meta as { env?: Record<string, string | undefined> }).env || {};

export const SUPABASE_URL = (
  env.VITE_SUPABASE_URL || 'https://ohlnejmtkveqvophtnsh.supabase.co'
)
  .trim()
  .replace(/\/+$/, '');

export const SUPABASE_ANON_KEY = (
  env.VITE_SUPABASE_ANON_KEY || 'sb_publishable_5M4WIK_VOiTebsM6PN4NNg_lPPSdB1O'
).trim();

export function createSupabaseClientWithConfig(
  url: string = SUPABASE_URL,
  key: string = SUPABASE_ANON_KEY
): SupabaseClient {
  return createClient(url.trim().replace(/\/+$/, ''), key.trim(), {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
}

export const supabase: SupabaseClient = createSupabaseClientWithConfig(
  SUPABASE_URL,
  SUPABASE_ANON_KEY
);
