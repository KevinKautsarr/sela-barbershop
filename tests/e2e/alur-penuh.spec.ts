import { expect, test } from "@playwright/test";
import { ids, must, resetDb, signInAs, staffPage, taken, takeNumber } from "./helpers";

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

test("satu pelanggan dari selesai, dibayar, masuk laporan, sampai memberi ulasan", async ({ browser, page }) => {
  await resetDb();
  const mine = await taken({ name: "Sari", barber: ids.rian });
  const rian = await signInAs("rian");
  must(await rian.rpc("call_next", { p_barber_id: ids.rian }));
  for (const action of ["start", "finish"]) must(await rian.rpc("transition_ticket", { p_ticket_id: mine.id, p_action: action }));

  const kasir = await staffPage(browser, "kasir");
  await kasir.goto("/kasir");
  await kasir.getByRole("button", { name: /Sari/ }).click();
  await kasir.getByRole("button", { name: "Tambah Pomade" }).click();
  await kasir.getByRole("button", { name: "Rp130.000", exact: true }).click();
  await kasir.getByRole("button", { name: "Catat pembayaran" }).click();
  await expect(kasir.getByText("Nomor 1 tercatat, Rp130.000.")).toBeVisible();

  const owner = await staffPage(browser, "owner");
  await owner.goto("/kelola/laporan");
  await expect(owner.getByRole("region", { name: "Pendapatan" })).toContainText("Rp130.000");
  // Komisi hanya dari layanan: 40% dari Rp45.000.
  await expect(owner.getByRole("table", { name: "Komisi kapster" })).toContainText("Rp18.000");

  await page.goto(`/t/${mine.token}`);
  await page.getByText("5 dari 5").check({ force: true });
  await page.getByRole("button", { name: "Kirim ulasan" }).click();
  await expect(page.getByText("Terima kasih, ulasanmu tersimpan.")).toBeVisible();
  await page.goto("/");
  await expect(page.getByRole("region", { name: "Kapster" })).toContainText("5,0 dari 1 ulasan");
  await Promise.all([kasir.context().close(), owner.context().close()]);
});
