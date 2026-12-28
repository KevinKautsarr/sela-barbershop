import { expect, test, type Page } from "@playwright/test";
import { admin, daysAgo, ids, must, noHorizontalScroll, resetDb, staffPage, taken } from "./helpers";

test.beforeEach(() => resetDb());

async function finished(name = "Sari") {
  const ticket = await taken({ name });
  must(await admin.from("tickets").update({ status: "done", barber_id: ids.rian, finished_at: new Date().toISOString() }).eq("id", ticket.id));
  return ticket;
}
const sales = async () => must(await admin.from("sales").select("*"));
const list = (page: Page) => page.getByRole("region", { name: "Belum dibayar" });
const pay = (page: Page) => page.getByRole("button", { name: "Catat pembayaran" });

test("kapster tidak bisa membuka kasir atau datanya", async ({ browser, request }) => {
  const page = await staffPage(browser, "rian");
  expect((await page.goto("/kasir"))!.status()).toBe(404);
  expect((await page.request.get("/api/staff/register")).status()).toBe(403);
  expect((await request.get("/api/staff/register")).status()).toBe(401);
  await page.context().close();
});

test.describe("sebagai kasir", () => {
  let page: Page;
  test.beforeEach(async ({ browser }) => {
    page = await staffPage(browser, "kasir");
  });
  test.afterEach(() => page.context().close());

  test("nomor yang baru selesai muncul, dibayar tunai, lalu hilang", async () => {
    await page.goto("/kapster");
    await page.getByRole("link", { name: "Kasir" }).click();
    await expect(list(page)).toContainText("Belum ada yang perlu dibayar.");
    await finished();
    await list(page).getByRole("button", { name: /Sari/ }).click();
    await page.getByRole("button", { name: "Tambah Pomade" }).click();
    await page.getByRole("button", { name: "Tambah Pomade" }).click();
    await page.getByLabel("Uang diterima").fill("200.000");
    await expect(page.getByText("Kurang Rp15.000")).toBeVisible();
    await page.getByRole("button", { name: "Rp220.000" }).click();
    await expect(page.getByText("Kembalian Rp5.000")).toBeVisible();
    await pay(page).click();
    const receipt = page.getByRole("status").filter({ hasText: "tercatat" });
    await expect(receipt).toContainText("Rp215.000");
    await expect(receipt).toContainText("Kembalian Rp5.000");
    await expect(list(page).getByRole("button", { name: /Sari/ })).toHaveCount(0);
    await expect(page.getByRole("region", { name: "Transaksi hari ini" })).toContainText("Potong, Pomade x2");
    expect(await sales()).toMatchObject([{ total_idr: 215000, method: "cash", cash_received_idr: 220000 }]);
  });

  test("ketukan ganda dan jawaban yang hilang tetap satu transaksi", async () => {
    await finished();
    await page.goto("/kasir");
    await list(page).getByRole("button", { name: /Sari/ }).click();
    await page.getByRole("radio", { name: "QRIS" }).check({ force: true });
    await expect(page.getByText("Pastikan pembayaran masuk di aplikasi QRIS toko.")).toBeVisible();
    let lost = true;
    await page.route("**/kasir", async (route) => {
      if (route.request().method() !== "POST" || !lost) return route.fallback();
      lost = false;
      await route.fetch();
      await route.abort();
    });
    await pay(page).dblclick();
    await expect(page.getByText("Belum pasti tercatat. Tekan lagi, tidak akan tercatat dua kali.")).toBeVisible();
    expect(await sales()).toHaveLength(1);
    await pay(page).click();
    await expect(page.getByRole("status").filter({ hasText: "tercatat" })).toContainText("Rp45.000");
    expect(await sales()).toHaveLength(1);
  });

  test("keranjang yang diubah setelah jawaban hilang tidak dianggap berhasil", async () => {
    await page.goto("/kasir");
    await page.getByRole("button", { name: "Jual produk saja" }).click();
    await page.getByRole("button", { name: "Tambah Clay" }).click();
    await page.getByRole("radio", { name: "QRIS" }).check({ force: true });
    let lost = true;
    await page.route("**/kasir", async (route) => {
      if (route.request().method() !== "POST" || !lost) return route.fallback();
      lost = false;
      await route.fetch();
      await route.abort();
    });
    await pay(page).click();
    await expect(page.getByText("Belum pasti tercatat.")).toBeVisible();
    await page.getByRole("button", { name: "Tambah Clay" }).click();
    await pay(page).click();
    await expect(page.getByText("Pembayaran sebelumnya sudah tercatat.")).toBeVisible();
    await expect(pay(page)).toBeDisabled();
    await page.getByRole("button", { name: "Mulai transaksi baru" }).click();
    await page.getByRole("button", { name: "Jual produk saja" }).click();
    await page.getByRole("button", { name: "Tambah Clay" }).click();
    await pay(page).click();
    await expect(page.getByRole("status").filter({ hasText: "tercatat" })).toContainText("Rp95.000");
    expect(await sales()).toHaveLength(2);
  });

  test("jumlah berhenti di stok, dan stok kosong ditulis Habis", async () => {
    must(await admin.from("products").update({ stock: 1 }).eq("id", ids.pomade));
    must(await admin.from("products").update({ stock: 0 }).eq("id", ids.clay));
    await page.goto("/kasir");
    await page.getByRole("button", { name: "Jual produk saja" }).click();
    await page.getByRole("button", { name: "Tambah Pomade" }).click();
    await expect(page.getByRole("button", { name: "Tambah Pomade" })).toBeDisabled();
    await expect(page.getByRole("button", { name: "Tambah Clay" })).toHaveCount(0);
    await expect(page.getByRole("listitem").filter({ hasText: "Clay" })).toContainText("Habis");
  });

  test("ditolak server: keranjang tetap utuh dan alasannya tampil", async () => {
    await page.goto("/kasir");
    await page.getByRole("button", { name: "Jual produk saja" }).click();
    await page.getByRole("button", { name: "Tambah Pomade" }).click();
    await page.getByRole("radio", { name: "QRIS" }).check({ force: true });
    await page.route("**/api/staff/register", (route) => route.abort());
    must(await admin.from("products").update({ price_idr: 90000 }).eq("id", ids.pomade));
    await pay(page).click();
    await expect(page.getByText("Harga baru saja berubah. Periksa totalnya, lalu catat lagi.")).toBeVisible();
    must(await admin.from("products").update({ price_idr: 85000, stock: 0 }).eq("id", ids.pomade));
    await pay(page).click();
    await expect(page.getByText("Stok tidak cukup. Periksa jumlah produk.")).toBeVisible();
    await expect(page.getByLabel("Jumlah Pomade")).toHaveText("1");
    expect(await sales()).toHaveLength(0);
  });

  test("tunai tanpa isian uang diarahkan ke isiannya", async () => {
    await finished();
    await page.goto("/kasir");
    await list(page).getByRole("button", { name: /Sari/ }).click();
    await pay(page).click();
    await expect(page.getByText("Isi uang yang diterima.")).toBeVisible();
    await expect(page.getByLabel("Uang diterima")).toBeFocused();
  });

  test("nomor hari sebelumnya tampil terpisah, paling lama tujuh hari", async () => {
    for (const [name, days] of [["Lama", 2], ["Basi", 8]] as const) {
      const ticket = await finished(name);
      must(await admin.from("tickets").update({ service_date: daysAgo(days) }).eq("id", ticket.id));
    }
    await page.goto("/kasir");
    await expect(page.getByRole("region", { name: "Dari hari sebelumnya" })).toContainText("Lama");
    await expect(page.getByText("Basi")).toHaveCount(0);
  });

  test("dua langkah di HP, dua kolom di layar lebar", async () => {
    await finished();
    await page.goto("/kasir");
    await expect(pay(page)).toBeHidden();
    await list(page).getByRole("button", { name: /Sari/ }).click();
    await expect(list(page)).toBeHidden();
    await expect(page.getByRole("button", { name: "Kembali ke daftar" })).toBeInViewport({ ratio: 1 });
    expect(await noHorizontalScroll(page)).toBe(true);
    await page.getByRole("button", { name: "Kembali ke daftar" }).click();
    await expect(list(page)).toBeVisible();
    await page.setViewportSize({ width: 1280, height: 800 });
    await expect(list(page)).toBeVisible();
    await expect(pay(page)).toBeVisible();
  });
});
