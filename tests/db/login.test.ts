import { beforeEach, expect, test } from "vitest";
import { demoLoginAction } from "@/app/masuk/actions";
import { createAuth } from "@/lib/auth-config";
import { admin, db, must, resetDb } from "./helpers";

const auth = createAuth({ pool: db.pool, secret: process.env.BETTER_AUTH_SECRET!, baseURL: "http://localhost:3000" });
const email = "rian@sela.test";
const password = process.env.SEED_STAFF_PASSWORD!;

beforeEach(async () => {
  await resetDb();
  await db.query("delete from public.auth_session");
});

test("kata sandi disimpan sebagai hash", async () => {
  for (const { password: stored } of must(await admin.from("auth_account").select("password"))) {
    expect(stored.length).toBeGreaterThan(60);
    expect(stored).not.toContain(password);
  }
});

test("login membuat sesi, logout menghapusnya di server", async () => {
  const response = await auth.api.signInEmail({ body: { email, password }, asResponse: true });
  const cookie = response.headers.get("set-cookie")!;
  expect(cookie).toMatch(/HttpOnly/i);
  expect(cookie).toMatch(/SameSite=Lax/i);
  const headers = new Headers({ cookie: cookie.split(";")[0] });
  expect((await auth.api.getSession({ headers }))?.user.email).toBe(email);

  await auth.api.signOut({ headers });
  expect(await auth.api.getSession({ headers })).toBeNull();
  expect(must(await admin.from("auth_session").select("id"))).toEqual([]);
});

test("kata sandi salah dan email tak dikenal ditolak dengan cara yang sama", async () => {
  const attempts = [{ email, password: "kata-sandi-yang-salah" }, { email: "tamu@sela.test", password }];
  const errors = await Promise.all(attempts.map((body) => auth.api.signInEmail({ body }).catch((e: unknown) => e)));
  expect(errors[0]).toMatchObject({ statusCode: 401 });
  expect((errors[1] as Error).message).toBe((errors[0] as Error).message);
});

test("cookie sesi yang diubah ditolak", async () => {
  const response = await auth.api.signInEmail({ body: { email, password }, asResponse: true });
  const [pair] = response.headers.get("set-cookie")!.split(";");
  const [key, value] = pair.split("=");
  const forged = `${key}=${value.slice(0, 32)}.${"A".repeat(43)}%3D`;
  expect(await auth.api.getSession({ headers: new Headers({ cookie: forged }) })).toBeNull();
});

test("masuk demo ditolak tanpa mode demo", async () => {
  const form = new FormData();
  form.set("role", "owner");
  expect(await demoLoginAction({}, form)).toEqual({ error: "Akun ini tidak punya akses." });
  expect(must(await admin.from("auth_session").select("id"))).toEqual([]);
});

test("pendaftaran akun publik ditutup", async () => {
  const body = { email: "tamu@sela.test", password: "sandi-panjang-sekali", name: "Tamu" };
  await expect(auth.api.signUpEmail({ body })).rejects.toThrow();
  expect(must(await admin.from("auth_user").select("id").eq("email", body.email))).toEqual([]);
});
