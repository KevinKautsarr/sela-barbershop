import { afterAll, beforeEach, expect, test } from "vitest";
import { refreshDemo } from "@/lib/demo/refresh";
import { admin, db, demoFilled, ids, must, resetDb, taken } from "./helpers";

beforeEach(() => resetDb());
// Tes terakhir menonaktifkan satu layanan; demo:day membutuhkan semuanya.
afterAll(() => resetDb());

const tickets = async () => must(await admin.from("tickets").select("id"));

test("tanpa penanda demo, tidak ada yang dihapus", async () => {
  const { id } = await taken();
  await expect(refreshDemo(db.transaction)).rejects.toThrow("DEMO_NOT_READY");
  expect(await tickets()).toEqual([{ id }]);
});

test.each([
  ["belum sejam: dibiarkan", "59 minutes", 0, false],
  ["sejam: diisi ulang", "60 minutes", 0, true],
  ["harinya berganti: diisi ulang walau baru", "5 minutes", 1, true],
])("%s", async (_name, age, daysBack, filled) => {
  await demoFilled(age, daysBack);
  const { id } = await taken();
  expect(await refreshDemo(db.transaction)).toBe(filled);
  expect((await tickets()).some((t: { id: string }) => t.id === id)).toBe(!filled);
});

test("dua orang bersamaan hanya mengisi sekali", async () => {
  await demoFilled("2 hours");
  const filled = await Promise.all([refreshDemo(db.transaction), refreshDemo(db.transaction)]);
  expect(filled.sort()).toEqual([false, true]);
  expect(must(await admin.from("tickets").select("id").eq("status", "waiting"))).toHaveLength(6);
});

test("isinya membuat toko demo buka sepanjang hari", async () => {
  await demoFilled("2 hours");
  await refreshDemo(db.transaction);
  const shop = must(await admin.from("shop_settings").select("is_open, open_time, close_time").eq("id", 1).single());
  expect(shop).toEqual({ is_open: true, open_time: "00:00:00", close_time: "23:59:59" });
});

test("gagal di tengah: data lama utuh", async () => {
  await demoFilled("2 hours");
  const { id } = await taken();
  must(await admin.from("services").update({ is_active: false }).eq("id", ids.potong).select("id"));
  await expect(refreshDemo(db.transaction)).rejects.toThrow("tidak lengkap");
  expect(await tickets()).toEqual([{ id }]);
});
