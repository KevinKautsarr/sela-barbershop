import "server-only";
import { createServerClient as createSsrClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { env } from "@/lib/env";

/** Klien dengan sesi staf dari cookie; RLS berlaku. */
export async function createServerClient() {
  const store = await cookies();
  return createSsrClient(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, {
    cookies: {
      getAll: () => store.getAll(),
      setAll: (list) => {
        try {
          for (const { name, value, options } of list) store.set(name, value, options);
        } catch {
          // Server Component tidak boleh menulis cookie; proxy.ts yang menyegarkan sesi.
        }
      },
    },
  });
}
