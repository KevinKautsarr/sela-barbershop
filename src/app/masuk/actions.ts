"use server";

import { ipAddress } from "@vercel/functions";
import { APIError } from "better-auth/api";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth, findStaff } from "@/lib/auth";
import { query } from "@/lib/db";
import { queueErrorMessage } from "@/lib/queue/errors";

export type LoginState = { email: string; error?: string };

const MAX_FAILURES = 10;

export async function loginAction(_previous: LoginState, form: FormData): Promise<LoginState> {
  const email = String(form.get("email") ?? "").trim();
  const password = String(form.get("password") ?? "");
  if (!email || !password) return { email, error: "Isi email dan kata sandi." };

  try {
    const requestHeaders = await headers();
    const ip = ipAddress({ headers: requestHeaders }) ?? "lokal";
    // Dicatat sebelum diperiksa, supaya tebakan yang dikirim serentak ikut terhitung.
    await query("delete from public.login_attempts where at < now() - interval '5 minutes'");
    const [attempt] = await query<{ id: string }>("insert into public.login_attempts (ip) values ($1) returning id", [ip]);
    const [{ total }] = await query<{ total: number }>(
      "select count(*)::int as total from public.login_attempts where ip = $1",
      [ip],
    );
    if (total > MAX_FAILURES) {
      return { email, error: "Terlalu banyak percobaan. Tunggu beberapa menit, lalu coba lagi." };
    }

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

export async function logoutAction() {
  await auth.api.signOut({ headers: await headers() });
  redirect("/masuk");
}
