import { beforeEach, describe, expect, test } from "vitest";
import { admin, ids, must, nobody, resetDb, signInAs, taken, type StaffLogin } from "./helpers";
import type { Client } from "./client";

beforeEach(() => resetDb());

type Line = { product_id: string; qty: number };
type Sale = { id: string; total_idr: number; ticket_id: string | null; voided_at: string | null; cash_received_idr: number | null };
type Input = { ticket?: string | null; products?: Line[]; method?: string; cash?: number | null; key?: string };

async function pay(as: Client, input: Input = {}) {
  const { data, error } = await as.rpc("checkout", {
    p_ticket_id: input.ticket ?? null,
    p_products: JSON.stringify(input.products ?? []),
    p_method: input.method ?? "qris",
    p_cash_received: input.cash ?? null,
    p_idempotency_key: input.key ?? crypto.randomUUID(),
  });
  return { sale: (data as Sale[] | null)?.[0] ?? null, error: error?.message ?? null };
}

async function move(who: StaffLogin, id: string, action: string) {
  return (await (await signInAs(who)).rpc("transition_ticket", { p_ticket_id: id, p_action: action })).error?.message ?? null;
}

/** Nomor yang dipotong Rian sampai selesai. */
async function finished() {
  const ticket = await taken({ barber: ids.rian });
  must(await (await signInAs("rian")).rpc("call_next", { p_barber_id: ids.rian }));
  expect(await move("rian", ticket.id, "start")).toBeNull();
  expect(await move("rian", ticket.id, "finish")).toBeNull();
  return ticket;
}

const pomade = (qty: number): Line => ({ product_id: ids.pomade, qty });
const stock = async (id: string = ids.pomade) => must(await admin.from("products").select("stock").eq("id", id).single()).stock;
const sales = async () => must(await admin.from("sales").select("*")) as Sale[];
const items = async (sale: string) => must(await admin.from("sale_items").select("*").eq("sale_id", sale));

describe("mencatat pembayaran", () => {
  test("layanan dan produk tercatat dengan komisi kapster", async () => {
    const ticket = await finished();
    const { sale } = await pay(await signInAs("kasir"), { ticket: ticket.id, products: [pomade(2)], method: "cash", cash: 220000 });
    expect(sale).toMatchObject({ ticket_id: ticket.id, total_idr: 215000, cash_received_idr: 220000 });
    const lines = await items(sale!.id);
    expect(lines).toHaveLength(2);
    expect(lines.find((l: { kind: string }) => l.kind === "service")).toMatchObject({
      name: "Potong", qty: 1, unit_price_idr: 45000, barber_id: ids.rian, commission_pct: 40, commission_idr: 18000,
    });
    expect(lines.find((l: { kind: string }) => l.kind === "product")).toMatchObject({
      name: "Pomade", qty: 2, unit_price_idr: 85000, barber_id: null, commission_idr: 0,
    });
    expect(await stock()).toBe(8);
  });

  test("ketukan berulang hanya mencatat satu transaksi", async () => {
    const ticket = await finished();
    const kasir = await signInAs("kasir");
    const input = { ticket: ticket.id, products: [pomade(1)], key: crypto.randomUUID() };
    const results = await Promise.all(Array.from({ length: 5 }, () => pay(kasir, input)));
    expect(results.map((r) => r.error)).toEqual([null, null, null, null, null]);
    expect(new Set(results.map((r) => r.sale?.id)).size).toBe(1);
    expect(await sales()).toHaveLength(1);
    expect(await stock()).toBe(9);
  });

  test("kunci yang sama dengan isi berbeda ditolak", async () => {
    const [ticket, kasir] = [await finished(), await signInAs("kasir")];
    const input: Input = { ticket: ticket.id, products: [pomade(1)], key: crypto.randomUUID() };
    expect((await pay(kasir, input)).error).toBeNull();
    const changed: Input[] = [
      { products: [pomade(2)] },
      { products: [{ product_id: ids.clay, qty: 1 }] },
      { ticket: null },
      { method: "cash", cash: 500000 },
    ];
    for (const change of changed) expect((await pay(kasir, { ...input, ...change })).error).toBe("KEY_REUSED");
    expect(await stock()).toBe(9);
    expect(await sales()).toHaveLength(1);
  });

  test("satu nomor dibayar sekali, juga saat dua kasir bersamaan", async () => {
    const ticket = await finished();
    const [kasir, owner] = [await signInAs("kasir"), await signInAs("owner")];
    const results = await Promise.all([pay(kasir, { ticket: ticket.id }), pay(owner, { ticket: ticket.id })]);
    expect(results.map((r) => r.error).sort()).toEqual(["ALREADY_PAID", null]);
    expect((await pay(kasir, { ticket: ticket.id })).error).toBe("ALREADY_PAID");
  });

  test("stok terakhir hanya terjual sekali dan yang gagal tidak meninggalkan sisa", async () => {
    must(await admin.from("products").update({ stock: 1 }).eq("id", ids.pomade).select("id"));
    const kasir = await signInAs("kasir");
    const clay = { product_id: ids.clay, qty: 1 };
    const results = await Promise.all([pay(kasir, { products: [pomade(1), clay] }), pay(kasir, { products: [clay, pomade(1)] })]);
    expect(results.map((r) => r.error).sort()).toEqual(["OUT_OF_STOCK", null]);
    expect(await stock()).toBe(0);
    expect(await stock(ids.clay)).toBe(9);
    expect(await sales()).toHaveLength(1);
  });

  test("nomor yang belum selesai tidak bisa dibayar", async () => {
    const ticket = await taken({ barber: ids.rian });
    must(await (await signInAs("rian")).rpc("call_next", { p_barber_id: ids.rian }));
    await move("rian", ticket.id, "start");
    const kasir = await signInAs("kasir");
    expect((await pay(kasir, { ticket: ticket.id })).error).toBe("NOT_PAYABLE");
    expect((await pay(kasir, { ticket: crypto.randomUUID() })).error).toBe("NOT_FOUND");
  });

  test("uang tunai harus cukup, QRIS mengabaikannya", async () => {
    const kasir = await signInAs("kasir");
    expect((await pay(kasir, { products: [pomade(1)], method: "cash", cash: 84999 })).error).toBe("CASH_TOO_LOW");
    expect((await pay(kasir, { products: [pomade(1)], method: "cash" })).error).toBe("CASH_TOO_LOW");
    expect(await stock()).toBe(10);
    expect((await pay(kasir, { products: [pomade(1)], method: "qris", cash: 1 })).sale).toMatchObject({ cash_received_idr: null });
  });

  test("produk saja boleh, kosong tidak", async () => {
    const kasir = await signInAs("kasir");
    expect((await pay(kasir)).error).toBe("EMPTY_SALE");
    expect((await pay(kasir, { products: [pomade(1)] })).sale).toMatchObject({ ticket_id: null, total_idr: 85000 });
  });

  test("jumlah atau produk yang tidak sah ditolak, produk yang sama digabung", async () => {
    const kasir = await signInAs("kasir");
    must(await admin.from("products").update({ is_active: false }).eq("id", ids.clay).select("id"));
    const wrong = [pomade(0), pomade(-1), pomade(101), { product_id: ids.clay, qty: 1 }, { product_id: crypto.randomUUID(), qty: 1 }];
    for (const line of wrong) expect((await pay(kasir, { products: [line] })).error).toBe("INVALID_ITEM");
    expect((await pay(kasir, { products: [pomade(2), pomade(-1)] })).error).toBe("INVALID_ITEM");
    const { sale } = await pay(kasir, { products: [pomade(1), pomade(2)] });
    expect(await items(sale!.id)).toMatchObject([{ qty: 3 }]);
    expect(await stock()).toBe(7);
  });

  test.each([
    [45000, 33, 14850],
    [25001, 40, 10000],
  ])("komisi Rp%i dengan %i%% dibulatkan menjadi Rp%i", async (price, percent, commission) => {
    const ticket = await finished();
    must(await admin.from("tickets").update({ price_idr: price }).eq("id", ticket.id).select("id"));
    must(await admin.from("barbers").update({ commission_pct: percent }).eq("id", ids.rian).select("id"));
    const { sale } = await pay(await signInAs("kasir"), { ticket: ticket.id });
    must(await admin.from("barbers").update({ commission_pct: 50 }).eq("id", ids.rian).select("id"));
    expect(await items(sale!.id)).toMatchObject([{ commission_pct: percent, commission_idr: commission }]);
  });
});

describe("membatalkan transaksi", () => {
  test("stok kembali sekali dan nomornya bisa dibayar lagi", async () => {
    const ticket = await finished();
    const [kasir, owner] = [await signInAs("kasir"), await signInAs("owner")];
    const { sale } = await pay(kasir, { ticket: ticket.id, products: [pomade(2)] });
    const cancel = () => owner.rpc("void_sale", { p_sale_id: sale!.id });
    for (const result of await Promise.all([cancel(), cancel()])) expect(must(result)[0].voided_at).toBeTruthy();
    expect(await stock()).toBe(10);
    expect((await pay(kasir, { ticket: ticket.id })).error).toBeNull();
  });

  test("hanya pemilik", async () => {
    const kasir = await signInAs("kasir");
    const { sale } = await pay(kasir, { products: [pomade(1)] });
    expect((await kasir.rpc("void_sale", { p_sale_id: sale!.id })).error?.message).toBe("NOT_STAFF");
    expect(await stock()).toBe(9);
  });
});

describe("mengurungkan nomor yang dibayar", () => {
  test("ditolak sampai transaksinya dibatalkan", async () => {
    const ticket = await finished();
    const { sale } = await pay(await signInAs("kasir"), { ticket: ticket.id });
    expect(await move("rian", ticket.id, "reopen")).toBe("ALREADY_PAID");
    must(await (await signInAs("owner")).rpc("void_sale", { p_sale_id: sale!.id }));
    expect(await move("rian", ticket.id, "reopen")).toBeNull();
  });

  test("bersamaan dengan pembayaran, tepat satu yang berhasil", async () => {
    const kasir = await signInAs("kasir");
    for (let i = 0; i < 10; i++) {
      await resetDb();
      const ticket = await finished();
      const [paid, reopened] = await Promise.all([pay(kasir, { ticket: ticket.id }), move("rian", ticket.id, "reopen")]);
      expect([
        [null, "ALREADY_PAID"],
        ["NOT_PAYABLE", null],
      ]).toContainEqual([paid.error, reopened]);
    }
  });
});

describe("hak akses", () => {
  test("kapster dan sesi kosong tidak bisa mencatat", async () => {
    for (const as of [await signInAs("rian"), nobody]) expect((await pay(as, { products: [pomade(1)] })).error).toBe("NOT_STAFF");
    expect(await stock()).toBe(10);
  });

  test("penjualan hanya terbaca kasir dan pemilik", async () => {
    await pay(await signInAs("kasir"), { products: [pomade(1)] });
    for (const table of ["sales", "sale_items"]) {
      expect(must(await (await signInAs("rian")).from(table).select("*"))).toEqual([]);
      expect(must(await (await signInAs("kasir")).from(table).select("*"))).toHaveLength(1);
    }
  });

  test("tidak ada yang menulis penjualan atau stok secara langsung", async () => {
    const owner = await signInAs("owner");
    await pay(owner, { products: [pomade(1)] });
    const attempts = [
      owner.from("sales").insert({ service_date: "2026-01-01", method: "qris", total_idr: 1 }),
      owner.from("sales").update({ total_idr: 1 }),
      owner.from("sale_items").delete(),
      owner.from("products").update({ stock: 99 }).eq("id", ids.pomade),
    ];
    for (const attempt of attempts) expect((await attempt).error?.code).toBe("42501");
  });

  test("hanya pemilik yang mengubah produk", async () => {
    const change = (as: Client) => as.from("products").update({ price_idr: 90000 }).eq("id", ids.pomade).select("id");
    expect(must(await change(await signInAs("kasir")))).toEqual([]);
    expect(must(await change(await signInAs("owner")))).toHaveLength(1);
    expect((await (await signInAs("kasir")).from("products").insert({ name: "Sisir", price_idr: 1 })).error?.code).toBe("42501");
  });
});
