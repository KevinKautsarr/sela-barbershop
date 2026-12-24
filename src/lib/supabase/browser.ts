import { createBrowserClient as createSsrClient } from "@supabase/ssr";
import { env } from "@/lib/env";

export function createBrowserClient() {
  return createSsrClient(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY);
}
