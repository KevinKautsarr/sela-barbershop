import { beforeEach, expect, test } from "vitest";
import { admin, ids, must, nobody, resetDb, signInAs } from "./helpers";
import type { Client } from "./client";

beforeEach(() => resetDb());
const adjust = async (as: Client, delta: number) =>
  (await as.rpc("adjust_stock", { p_product_id: ids.pomade, p_delta: delta })).error?.message ?? null;
const stock = async () => must(await admin.from("products").select("stock").eq("id", ids.pomade).single()).stock;

test("bersamaan dengan penjualan, tidak ada perubahan yang hilang", async () => {
  const [owner, kasir] = [await signInAs("owner"), await signInAs("kasir")];
  const sale = kasir.rpc("checkout", {
    p_ticket_id: null, p_products: JSON.stringify([{ product_id: ids.pomade, qty: 2 }]), p_method: "qris",
    p_cash_received: null, p_idempotency_key: crypto.randomUUID(),
  });
  const [error, sold] = await Promise.all([adjust(owner, -3), sale]);
  expect([error, sold.error]).toEqual([null, null]);
  expect(await stock()).toBe(5);
});

test("stok tidak bisa minus", async () => {
  expect(await adjust(await signInAs("owner"), -11)).toBe("OUT_OF_STOCK");
  expect(await stock()).toBe(10);
});

test("hanya pemilik", async () => {
  for (const as of [await signInAs("kasir"), await signInAs("rian"), nobody]) expect(await adjust(as, 1)).toBe("NOT_STAFF");
});
