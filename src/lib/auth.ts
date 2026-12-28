import "server-only";
import { nextCookies } from "better-auth/next-js";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { cache } from "react";
import { createAuth } from "@/lib/auth-config";
import { asStaff, attempt, pool, type DbResult, type Query } from "@/lib/db";
import { demoSignIn } from "@/lib/demo/sign-in";
import { env } from "@/lib/env";
import { serverEnv } from "@/lib/env.server";

export const auth = createAuth({
  pool,
  secret: serverEnv.BETTER_AUTH_SECRET,
  baseURL: env.NEXT_PUBLIC_SITE_URL,
  // nextCookies harus terakhir, supaya cookie dari yang lain ikut terkirim.
  plugins: [demoSignIn(), nextCookies()],
});

export type StaffRole = "owner" | "cashier" | "barber";
export type Staff = { userId: string; role: StaffRole; barberId: string | null };

/** RLS menyembunyikan baris staf yang kapsternya sudah dinonaktifkan. */
export async function findStaff(userId: string): Promise<Staff | null> {
  const [row] = await asStaff(userId, (q) =>
    q<{ role: StaffRole; barber_id: string | null }>("select role, barber_id from public.staff where user_id = $1", [userId]),
  );
  return row ? { userId, role: row.role, barberId: row.barber_id } : null;
}

/** Sesi diperiksa ke database, bukan sekadar membaca cookie. */
export const getStaff = cache(async (): Promise<Staff | null> => {
  const session = await auth.api.getSession({ headers: await headers() });
  return session && findStaff(session.user.id);
});

export async function requireStaff(roles?: StaffRole[]): Promise<Staff> {
  const staff = await getStaff();
  if (!staff) redirect("/masuk");
  if (roles && !roles.includes(staff.role)) notFound();
  return staff;
}

/** Untuk aksi: tanpa sesi dianggap ditolak database, dan izin selebihnya diperiksa di sana. */
export async function attemptAsStaff<Row>(run: (q: Query) => Promise<Row[]>): Promise<DbResult<Row[]>> {
  const staff = await getStaff();
  if (!staff) return { data: null, error: { code: "42501", message: "NOT_STAFF" } };
  return attempt(() => asStaff(staff.userId, run));
}
