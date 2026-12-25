import { afterAll, expect, test } from "vitest";
import { attempt, createDb } from "@/lib/db/core";
import { db } from "./helpers";

const own = createDb(process.env.DATABASE_URL!);
afterAll(() => own.pool.end());

const whoami = "select current_user::text as role, public.current_user_id() as id";

test("transaksi staf memakai role dan identitas staf", async () => {
  expect(await own.asStaff("u1", (q) => q(whoami))).toEqual([{ role: "app_staff", id: "u1" }]);
});

test("identitas tidak pernah terbawa ke pemakai koneksi berikutnya", async () => {
  const outcomes = [
    () => own.asStaff("u1", (q) => q("select 1")),
    () => own.asStaff("u1", (q) => q("select * from public.auth_user")),
    () => own.asStaff("u1", async () => Promise.reject(new Error("kode aplikasi gagal"))),
  ];
  for (const run of outcomes) {
    await attempt(run);
    const seen = await Promise.all(Array.from({ length: 20 }, () => own.query(whoami)));
    expect(seen.flat()).toEqual(Array(20).fill({ role: "sela", id: null }));
  }
});

test("perubahan dibatalkan jika transaksi gagal di tengah", async () => {
  const [owner] = await db.query<{ user_id: string }>("select user_id from public.staff where role = 'owner'");
  await attempt(() =>
    own.asStaff(owner.user_id, async (q) => {
      expect(await q("update public.shop_settings set name = 'Rusak' returning id")).toHaveLength(1);
      throw new Error("berhenti");
    }),
  );
  expect(await own.query("select name from public.shop_settings")).toEqual([{ name: "Sela Barbershop" }]);
});

test("tanggal tetap teks dan waktu bisa dibaca Date.parse", async () => {
  const [row] = await own.query<{ d: string; t: string }>(
    "select '2026-12-24'::date as d, '2026-12-24T01:02:03.456+07:00'::timestamptz as t",
  );
  expect(row.d).toBe("2026-12-24");
  expect(Date.parse(row.t)).toBe(Date.parse("2026-12-23T18:02:03.456Z"));
});

test("query yang macet dihentikan sebelum 8 detik dan pool tetap bisa dipakai", async () => {
  const started = Date.now();
  expect((await attempt(() => own.asStaff("u1", (q) => q("select pg_sleep(20)")))).error).not.toBeNull();
  expect(Date.now() - started).toBeLessThan(8_000);
  expect(await own.query(whoami)).toEqual([{ role: "sela", id: null }]);
});
