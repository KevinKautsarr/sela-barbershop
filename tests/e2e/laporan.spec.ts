import { expect, test, type Page } from "@playwright/test";
import { admin, daysAgo, ids, must, noHorizontalScroll, resetDb, signInAs, staffPage, taken } from "./helpers";

let owner: Page;
test.beforeEach(async ({ browser }) => {
  await resetDb();
  owner = await staffPage(browser, "owner");
});
test.afterEach(() => owner.context().close());

async function sell(days = 0) {
  const ticket = await taken();
  must(await admin.from("tickets").update({ status: "done", barber_id: ids.rian }).eq("id", ticket.id));
  const [sale] = must(
    await (await signInAs("kasir")).rpc("checkout", {
      p_ticket_id: ticket.id, p_products: "[]", p_method: "qris", p_cash_received: null, p_idempotency_key: crypto.randomUUID(),
    }),
  );
  if (days) must(await admin.from("sales").update({ service_date: daysAgo(days) }).eq("id", sale.id));
  return ticket;
}
const revenue = () => owner.getByRole("region", { name: "Pendapatan" });
const commission = () => owner.getByRole("table", { name: "Komisi kapster" }).getByRole("row", { name: /Rian/ });

test("hanya pemilik yang membuka laporan", async ({ browser }) => {
  const kasir = await staffPage(browser, "kasir");
  expect((await kasir.goto("/kelola/laporan"))!.status()).toBe(404);
  await kasir.context().close();
});

test("tanpa transaksi mengatakannya", async () => {
  await owner.goto("/kelola");
  await expect(owner).toHaveURL(/\/kelola\/laporan$/);
  await expect(owner.getByText("Belum ada transaksi di rentang ini.")).toBeVisible();
});

test("membatalkan transaksi mengurangi pendapatan dan komisi", async () => {
  await sell();
  const second = await sell();
  await owner.goto("/kelola/laporan");
  await expect(revenue()).toContainText("Rp90.000");
  await expect(commission()).toContainText("Rp36.000");
  await owner.getByRole("button", { name: `Batalkan transaksi nomor ${second.number}` }).click();
  await expect(owner.getByText(`Batalkan nomor ${second.number}, Rp45.000?`)).toBeVisible();
  await owner.getByRole("button", { name: "Tidak jadi" }).click();
  await expect(revenue()).toContainText("Rp90.000");
  await owner.getByRole("button", { name: `Batalkan transaksi nomor ${second.number}` }).click();
  await owner.getByRole("button", { name: "Ya, batalkan" }).click();
  await expect(revenue()).toContainText("Rp45.000");
  await expect(commission()).toContainText("Rp18.000");
  await expect(owner.getByText("Dibatalkan")).toBeVisible();
});

test("rentang tersimpan di alamat, grafik punya tabel", async () => {
  await sell();
  await sell(3);
  await owner.goto("/kelola/laporan");
  await expect(owner.getByRole("figure")).toHaveCount(0);
  await owner.getByRole("link", { name: "7 hari" }).click();
  await expect(owner).toHaveURL(/rentang=7-hari$/);
  await expect(revenue()).toContainText("Rp90.000");
  await expect(owner.getByRole("figure")).toBeVisible();
  await owner.getByText("Lihat sebagai tabel").click();
  await expect(owner.getByRole("table", { name: "Pendapatan per hari" }).getByRole("row")).toHaveCount(8);
  expect(await noHorizontalScroll(owner)).toBe(true);
  await owner.reload();
  await expect(owner.getByRole("link", { name: "7 hari" })).toHaveAttribute("aria-current", "page");
});

test("komisi baru berlaku untuk pembayaran berikutnya", async () => {
  await sell();
  await owner.goto("/kelola/kapster");
  await expect(async () => {
    const toggle = owner.getByRole("button", { name: "Ubah Rian", exact: true });
    if (await toggle.isVisible()) await toggle.click();
    await expect(owner.getByRole("form", { name: "Rian" }).getByLabel("Komisi")).toBeVisible({ timeout: 500 });
  }).toPass();
  const rian = owner.getByRole("form", { name: "Rian" });
  await rian.getByLabel("Komisi").fill("101");
  await rian.getByRole("button", { name: "Simpan" }).click();
  await expect(rian.getByText("Isi komisi antara 0 dan 100 persen.")).toBeVisible();
  await rian.getByLabel("Komisi").fill("50");
  await rian.getByRole("button", { name: "Simpan" }).click();
  await expect(rian.getByText("Tersimpan")).toBeVisible();
  await sell();
  await owner.goto("/kelola/laporan");
  await expect(commission()).toContainText("Rp40.500");
});
