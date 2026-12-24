import { expect, test } from "@playwright/test";
import { resetDb, staffPage, takeNumber } from "./helpers";

test("satu pelanggan dari ambil nomor sampai selesai, di tiga layar", async ({ browser, page }) => {
  await resetDb();
  const tv = await (await browser.newContext({ viewport: { width: 1920, height: 1080 } })).newPage();
  await tv.goto("/tv");
  const rian = await staffPage(browser, "rian");
  await rian.goto("/kapster");
  for (const screen of [tv, rian]) await expect(screen.getByText("Langsung")).toBeVisible();

  await takeNumber(page, "Sari");
  await expect(page.getByRole("heading", { name: "Kamu berikutnya. Merapat ke toko, ya." })).toBeVisible();
  await expect(page.getByText("Langsung")).toBeVisible();
  await expect(rian.getByRole("region", { name: "Menunggu" })).toContainText("Sari");

  await rian.getByRole("button", { name: "Panggil berikutnya" }).click();
  await expect(page.getByRole("heading", { name: "Giliranmu. Silakan ke Kursi 1, Rian." })).toBeVisible();
  await expect(tv.getByRole("region", { name: "Dipanggil" })).toContainText("Kursi 1 · Rian");

  await rian.getByRole("button", { name: "Mulai" }).click();
  await expect(page.getByRole("heading", { name: "Sedang dilayani Rian." })).toBeVisible();
  await expect(tv.getByText("Menunggu panggilan berikutnya")).toBeVisible();

  await rian.getByRole("button", { name: "Selesai" }).click();
  await expect(page.getByRole("heading", { name: "Selesai. Terima kasih sudah mampir." })).toBeVisible();
  await expect(rian.getByRole("button", { name: "Panggil berikutnya" })).toBeDisabled();
  await Promise.all([tv.context().close(), rian.context().close()]);
});
