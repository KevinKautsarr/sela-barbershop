"use server";

import { ipAddress } from "@vercel/functions";
import { APIError } from "better-auth/api";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth, findStaff } from "@/lib/auth";
import { query, transaction } from "@/lib/db";
import { isDemo } from "@/lib/demo/mode";
import { DEMO_NOT_READY, refreshDemo } from "@/lib/demo/refresh";
import { queueErrorMessage } from "@/lib/queue/errors";

export type LoginState = { email: string; error?: string };

const MAX_ATTEMPTS = 10;
const tooMany = "Terlalu banyak percobaan. Tunggu beberapa menit, lalu coba lagi.";

/** Dicatat sebelum diperiksa, supaya percobaan yang dikirim serentak ikut terhitung. */
async function recordAttempt(requestHeaders: Headers): Promise<{ id: string; allowed: boolean }> {
  const ip = ipAddress({ headers: requestHeaders }) ?? "lokal";
  await query("delete from public.login_attempts where at < now() - interval '5 minutes'");
  const [{ id }] = await query<{ id: string }>("insert into public.login_attempts (ip) values ($1) returning id", [ip]);
  const [{ total }] = await query<{ total: number }>("select count(*)::int as total from public.login_attempts where ip = $1", [ip]);
  return { id, allowed: total <= MAX_ATTEMPTS };
}

export async function loginAction(_previous: LoginState, form: FormData): Promise<LoginState> {
  const email = String(form.get("email") ?? "").trim();
  const password = String(form.get("password") ?? "");
  if (!email || !password) return { email, error: "Isi email dan kata sandi." };

  try {
    const requestHeaders = await headers();
    const attempt = await recordAttempt(requestHeaders);
    if (!attempt.allowed) return { email, error: tooMany };

    const { user, token } = await auth.api.signInEmail({ body: { email, password }, headers: requestHeaders });
    await query("delete from public.login_attempts where id = $1", [attempt.id]);
    if (!(await findStaff(user.id))) {
      const context = await auth.$context;
      await context.internalAdapter.deleteSession(token);
      (await cookies()).delete(context.authCookies.sessionToken.name);
      return { email, error: queueErrorMessage("NOT_STAFF") };
    }
  } catch (error) {
    if (error instanceof APIError && error.statusCode < 500) {
      return { email, error: "Email atau kata sandi belum cocok." };
    }
    console.error("masuk", error);
    return { email, error: "Belum berhasil masuk. Coba lagi." };
  }
  redirect("/kapster");
}

const demoAccounts = {
  owner: { login: "owner", home: "/kelola/laporan" },
  cashier: { login: "kasir", home: "/kasir" },
  barber: { login: "rian", home: "/kapster" },
} as const;

/** Masuk ke akun contoh tanpa kata sandi. Butuh mode demo dan database yang ditandai demo. */
export async function demoLoginAction(_previous: { error?: string }, form: FormData): Promise<{ error?: string }> {
  const role = String(form.get("role"));
  if (!isDemo || !Object.hasOwn(demoAccounts, role)) return { error: queueErrorMessage("NOT_STAFF") };
  const { login, home } = demoAccounts[role as keyof typeof demoAccounts];

  try {
    const requestHeaders = await headers();
    if (!(await recordAttempt(requestHeaders)).allowed) return { error: tooMany };
    await refreshDemo(transaction).catch((error: unknown) => {
      // Tanpa penanda, isinya mungkin data sungguhan: jangan pernah dibuka tanpa kata sandi.
      if (error instanceof Error && error.message === DEMO_NOT_READY) throw error;
      // Selain itu, data lama masih bisa dicoba.
      console.error("isi ulang demo", error);
    });
    await auth.api.demoSignIn({ body: { email: `${login}@sela.test` }, headers: requestHeaders });
  } catch (error) {
    console.error("masuk demo", error);
    return { error: "Belum berhasil masuk. Coba lagi." };
  }
  redirect(home);
}

export async function logoutAction() {
  await auth.api.signOut({ headers: await headers() });
  redirect("/masuk");
}
