import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "../types/supabase-database.types";

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL || "https://mlmflfjuhlyqmaukfbpo.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || "sb_publishable_missing_env_var";

if (!import.meta.env.VITE_SUPABASE_URL || !import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY) {
  console.warn(
    "[Supabase] Thiếu VITE_SUPABASE_URL hoặc VITE_SUPABASE_PUBLISHABLE_KEY trong Environment Variables (Vercel / .env)."
  );
}

/**
 * Supabase Browser Client sử dụng Publishable Key công khai an toàn (sb_publishable_...)
 * bật lưu trữ phiên, tự động làm mới Access Token (PKCE + Refresh Token Rotation).
 */
export const supabase: SupabaseClient<Database> = createClient<Database>(
  SUPABASE_URL,
  SUPABASE_PUBLISHABLE_KEY,
  {
    auth: {
      flowType: "pkce",
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
  }
);
