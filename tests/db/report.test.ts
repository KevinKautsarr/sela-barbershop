import { beforeEach, expect, test } from "vitest";
import { admin, daysAgo, ids, must, nobody, resetDb, signInAs, taken } from "./helpers";
import type { Client } from "./client";

beforeEach(() => resetDb());

async function report(from: number, to = 0, as?: Client) {
  const owner = as ?? (await signInAs("owner"));
  const { data, error } = await owner.rpc("sales_report", { p_from: daysAgo(from), p_to: daysAgo(to) });
  return { data: data?.[0]?.sales_report, error: error?.message ?? null };
}

async function sell({ barber = ids.rian as string, pomade = 0, days = 0, method = "qris" } = {}) {
  const ticket = await taken();
  const now = Date.now();
  must(
    await admin
      .from("tickets")
      .update({ status: "done", barber_id: barber, queued_at: new Date(now - 30 * 60_000).toISOString(), called_at: new Date(now - 20 * 60_000).toISOString(), finished_at: new Date(now).toISOString() })
      .eq("id", ticket.id),
  );
  const [sale] = must(
    await (await signInAs("kasir")).rpc("checkout", {
      p_ticket_id: ticket.id,
      p_products: JSON.stringify(pomade ? [{ product_id: ids.pomade, qty: pomade }] : []),
      p_method: method,
      p_cash_received: 1_000_000,
      p_idempotency_key: crypto.randomUUID(),
    }),
  );
  if (days) {
    must(await admin.from("sales").update({ service_date: daysAgo(days) }).eq("id", sale.id));
    must(await admin.from("tickets").update({ service_date: daysAgo(days) }).eq("id", ticket.id));
  }
  return sale as { id: string };
}

test("jumlahnya cocok dari semua sisi", async () => {
  await sell({ pomade: 2, method: "cash" });
  await sell({ barber: ids.bayu });
  await sell({ days: 2 });
  await sell({ days: 9 });
  const { data } = await report(6);
  expect(data).toMatchObject({
    revenueIdr: 305000, serviceIdr: 135000, productIdr: 170000, cashIdr: 215000, qrisIdr: 90000, saleCount: 3,
    topServices: [{ name: "Potong", count: 3, revenueIdr: 135000 }],
    barbers: [
      { id: ids.rian, name: "Rian", heads: 2, revenueIdr: 90000, commissionIdr: 36000 },
      { id: ids.bayu, name: "Bayu", heads: 1, revenueIdr: 45000, commissionIdr: 18000 },
    ],
    avgWaitMin: 10,
  });
  expect(data.daily).toHaveLength(7);
  expect(data.daily.map((d: { revenueIdr: number }) => d.revenueIdr)).toEqual([0, 0, 0, 0, 45000, 0, 260000]);
  expect(data.daily[6].date).toBe(daysAgo(0));
});

test("transaksi batal tidak dihitung", async () => {
  const sale = await sell({ pomade: 1 });
  must(await (await signInAs("owner")).rpc("void_sale", { p_sale_id: sale.id }));
  expect((await report(0)).data).toMatchObject({ revenueIdr: 0, serviceIdr: 0, productIdr: 0, saleCount: 0, topServices: [], barbers: [] });
});

test("kapster yang dinonaktifkan tetap mendapat komisinya", async () => {
  await sell({ barber: ids.dimas });
  must(await admin.from("barbers").update({ is_active: false }).eq("id", ids.dimas));
  expect((await report(0)).data.barbers).toMatchObject([{ name: "Dimas", commissionIdr: 18000 }]);
});

test("tanpa data semuanya nol", async () => {
  expect((await report(0)).data).toEqual({
    revenueIdr: 0, serviceIdr: 0, productIdr: 0, cashIdr: 0, qrisIdr: 0, saleCount: 0,
    daily: [{ date: daysAgo(0), revenueIdr: 0 }], topServices: [], barbers: [], avgWaitMin: null, skippedCount: 0,
  });
});

test("hanya pemilik", async () => {
  for (const as of [await signInAs("kasir"), await signInAs("rian"), nobody]) expect((await report(0, 0, as)).error).toBe("NOT_STAFF");
});

test.each([
  ["2026-12-24T16:30:00Z", "2026-12-24"],
  ["2026-12-24T17:30:00Z", "2026-12-25"],
])("%s masuk tanggal toko %s", async (at, date) => {
  expect(must(await admin.rpc("shop_date", { p_at: at }))).toEqual([{ shop_date: date }]);
});
