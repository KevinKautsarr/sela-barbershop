"use server";

import { redirect } from "next/navigation";
import { createServerClient } from "@/lib/supabase/server";

export type LoginState = { email: string; error?: string };

export async function loginAction(_previous: LoginState, form: FormData): Promise<LoginState> {
  const email = String(form.get("email") ?? "").trim();
  const password = String(form.get("password") ?? "");
  if (!email || !password) return { email, error: "Isi email dan kata sandi." };

  const client = await createServerClient();
  const { error } = await client.auth.signInWithPassword({ email, password });
  if (error?.code === "invalid_credentials") return { email, error: "Email atau kata sandi belum cocok." };
  if (error?.code === "over_request_rate_limit") {
    return { email, error: "Terlalu banyak percobaan. Tunggu beberapa menit, lalu coba lagi." };
  }
  if (error) return { email, error: "Belum berhasil masuk. Coba lagi." };
  redirect("/kapster");
}

export async function logoutAction() {
  const client = await createServerClient();
  await client.auth.signOut({ scope: "local" });
  redirect("/masuk");
}
