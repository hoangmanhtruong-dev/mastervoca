import { createClient, SupabaseClient } from '@supabase/supabase-js';

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

/** false khi chưa cấu hình .env.local: app vẫn chạy đầy đủ ở chế độ khách (local-first) */
export const isBackendConfigured = Boolean(url && key);

let client: SupabaseClient | null = null;

export function getSupabase(): SupabaseClient | null {
  if (!isBackendConfigured || typeof window === 'undefined') return null;
  client ??= createClient(url!, key!, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: false, // dùng mã OTP, không dùng liên kết chuyển hướng (phù hợp Tauri)
      storageKey: 'study_voca_auth',
    },
  });
  return client;
}
