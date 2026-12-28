import { expect, test, type Page } from "@playwright/test";
import { admin, demoFilled, ids, must, resetDb } from "../e2e/helpers";

test.beforeEach(async () => {
  await resetDb();
  await demoFilled("2 hours");
});

async function owner(page: Page) {
  await page.goto("/masuk");
  await page.getByRole("button", { name: "Masuk sebagai pemilik" }).click();
  await page.waitForURL("**/kelola/laporan");
}
const locked = "Di demo, bagian ini hanya bisa dilihat.";

test("katalog dan pengaturan toko hanya bisa dilihat", async ({ page }) => {
  await owner(page);
  for (const [tab, saved, added] of [["layanan", "Potong", "Layanan baru"], ["produk", "Pomade", "Produk baru"], ["kapster", "Rian", "Kapster baru"]]) {
    await page.goto(`/kelola/${tab}`);
    await page.getByRole("button", { name: `Ubah ${saved}`, exact: true }).click();
    for (const [title, button] of [[saved, "Simpan"], [added, "Tambah"]]) {
      const form = page.getByRole("form", { name: title, exact: true });
      await form.getByLabel("Nama").fill("Coretan");
      await form.getByRole("button", { name: button }).click();
      await expect(form.getByText(locked), title).toBeVisible();
    }
  }
  await page.goto("/kelola/toko");
  await page.getByRole("button", { name: "Tutup antrean" }).click();
  await expect(page.getByText(locked)).toBeVisible();
  await page.getByLabel("Nama toko").fill("Coretan");
  await page.getByRole("button", { name: "Simpan" }).click();
  await expect(page.getByText(locked)).toHaveCount(2);

  for (const table of ["services", "products", "barbers"]) {
    expect(JSON.stringify(must(await admin.from(table).select("name")))).not.toContain("Coretan");
  }
  expect(must(await admin.from("shop_settings").select("name, is_open").eq("id", 1).single())).toEqual({ name: "Sela Barbershop", is_open: true });
});

test("stok dan pembatalan transaksi tetap bisa dicoba", async ({ page }) => {
  await owner(page);
  await page.getByRole("button", { name: /^Batalkan/ }).first().click();
  await page.getByRole("button", { name: /^Ya, batalkan/ }).click();
  await expect.poll(async () => must(await admin.from("sales").select("voided_at")).filter((s: { voided_at: string | null }) => s.voided_at).length).toBe(1);

  await page.goto("/kelola/produk");
  await page.getByLabel(/Jumlah/).first().fill("5");
  await page.getByRole("button", { name: /^Tambah/ }).first().click();
  await expect.poll(async () => must(await admin.from("products").select("stock").eq("id", ids.pomade).single()).stock).toBe(15);
});

test("kontak dan catatan tidak diminta, dan tidak disimpan walau disisipkan", async ({ page }) => {
  await page.goto("/antre");
  await expect(page.getByText("Jangan isi data asli.")).toBeVisible();
  await expect(page.getByLabel("Nomor WhatsApp")).toHaveCount(0);
  await expect(page.getByText("Tambah WhatsApp atau catatan")).toHaveCount(0);
  await page.getByLabel("Nama panggilan").fill("Tamu");
  await page.evaluate(() => {
    const form = document.querySelector("form")!;
    for (const [name, value] of [["phone", "081234567890"], ["note", "rahasia"]]) {
      const input = Object.assign(document.createElement("input"), { type: "hidden", name, value });
      form.append(input);
    }
  });
  await page.getByRole("button", { name: "Ambil nomor" }).click();
  await page.waitForURL(/\/t\//);
  expect(must(await admin.from("tickets").select("phone, note").eq("customer_name", "Tamu").single())).toEqual({ phone: null, note: null });
});

test("isi yang ditinggal lama berhenti membangunkan database", async ({ request }) => {
  expect((await (await request.get("/api/queue")).json()).pollMs).toBe(600_000);
  await resetDb();
  await demoFilled("119 minutes");
  expect((await (await request.get("/api/queue")).json()).pollMs).toBe(5_000);
});
