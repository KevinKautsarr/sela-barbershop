import { expect, test, type Page } from "@playwright/test";
import { admin, checkAccessible, demoFilled, ids, must, noHorizontalScroll, resetDb } from "../e2e/helpers";

test.beforeEach(async () => {
  await resetDb();
  await demoFilled("2 hours");
});

const enter = async (page: Page, role: string) => {
  await page.goto("/masuk");
  await page.getByRole("button", { name: `Masuk sebagai ${role}` }).click();
};

test("pemilik masuk sekali tekan dan laporannya berisi", async ({ page }) => {
  await page.goto("/masuk");
  await expect(page.getByLabel("Kata sandi")).toHaveCount(0);
  await enter(page, "pemilik");
  await page.waitForURL("**/kelola/laporan");
  await expect(page.getByText("Demo: semua data contoh")).toBeVisible();
  // Tiga yang sudah dibayar hari ini: Rp45.000, Rp55.000, Rp65.000.
  await expect(page.getByRole("region", { name: "Pendapatan" })).toContainText("Rp165.000");
});

test("kasir mendapat nomor yang belum dibayar", async ({ page }) => {
  await enter(page, "kasir");
  await page.waitForURL("**/kasir");
  await expect(page.getByRole("button", { name: /Wahyu/ })).toBeVisible();
  await expect(page.getByText("Demo: semua data contoh")).toBeVisible();
});

test("kapster mendapat pelanggan di kursinya", async ({ page }) => {
  await enter(page, "kapster");
  await page.waitForURL("**/kapster");
  await expect(page.getByText("Arif").first()).toBeVisible();
  await expect(page.getByText("Demo: semua data contoh")).toBeVisible();
});

test("bisa dibaca pembaca layar dan teks 200% tetap muat", async ({ page }) => {
  for (const path of ["/", "/antre", "/masuk"]) {
    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto(path);
    await expect(page.getByText("Demo: semua data contoh")).toBeVisible();
    await checkAccessible(page);
    await page.addStyleTag({ content: "html{font-size:200%}" });
    expect(await noHorizontalScroll(page), path).toBe(true);
  }
});

test("dari halaman depan ke sisi staf lewat pita", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Coba sisi staf" }).click();
  await expect(page.getByRole("button", { name: "Masuk sebagai pemilik" })).toBeVisible();
});

test("database tanpa penanda demo tidak bisa dimasuki tanpa kata sandi", async ({ page }) => {
  await resetDb();
  await enter(page, "pemilik");
  await expect(page.getByText("Belum berhasil masuk. Coba lagi.")).toBeVisible();
  await page.goto("/kelola/laporan");
  await expect(page).toHaveURL(/\/masuk$/);
});

test("isi ulang yang gagal tidak menghalangi masuk", async ({ page }) => {
  must(await admin.from("services").update({ is_active: false }).eq("id", ids.potong).select("id"));
  await enter(page, "pemilik");
  await page.waitForURL("**/kelola/laporan");
});

test("masuk berulang kali dari satu alamat dibatasi", async ({ page }) => {
  await page.goto("/masuk");
  must(await admin.from("login_attempts").insert(Array.from({ length: 10 }, () => ({ ip: "lokal" }))));
  await enter(page, "pemilik");
  await expect(page.getByText("Terlalu banyak percobaan.")).toBeVisible();
});
