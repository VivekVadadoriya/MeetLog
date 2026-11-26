import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;

/**
 * Browser-only client. Implicit flow: the magic link carries the session in the
 * URL hash, which works even if the link is opened in a different tab than the one
 * that requested it (common on Android: email app → Chrome → installed PWA).
 */
export const supabase = createClient(url, key, {
  auth: {
    flowType: "implicit",
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
  },
});

export const MEDIA_BUCKET = "media";
