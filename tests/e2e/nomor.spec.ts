import { expect, test } from "@playwright/test";
import { admin, ids, must, noHorizontalScroll, reload, resetDb, signInAs, taken, takeNumber } from "./helpers";

test.beforeEach(() => resetDb());

const callNext = async () =>
  must(await (await signInAs("rian")).rpc("call_next", { p_barber_id: ids.rian })) as { id: string }[];

test("alur pelanggan: menunggu, dipanggil, dilayani, selesai", async ({ page }) => {
  await takeNumber(page);
  await expect(page.getByText("Nomor 1", { exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Kamu berikutnya. Merapat ke toko, ya." })).toBeVisible();
  await expect(page.getByText("Langsung")).toBeVisible();

  const [{ id }] = await callNext();
  await expect(page.getByRole("heading", { name: "Giliranmu. Silakan ke Kursi 1, Rian." })).toBeVisible();
  await expect(page).toHaveTitle("Giliranmu! · Sela");

  const rian = await signInAs("rian");
  must(await rian.rpc("transition_ticket", { p_ticket_id: id, p_action: "start" }));
  await expect(page.getByRole("heading", { name: "Sedang dilayani Rian." })).toBeVisible();
  must(await rian.rpc("transition_ticket", { p_ticket_id: id, p_action: "finish" }));
  await expect(page.getByRole("heading", { name: "Selesai. Terima kasih sudah mampir." })).toBeVisible();
  await expect(page.getByRole("button", { name: "Batalkan nomor" })).toHaveCount(0);
});

test("menampilkan jumlah orang di depan", async ({ page }) => {
  must(await admin.from("barbers").update({ status: "off" }).in("id", [ids.bayu, ids.dimas]).select());
  await taken();
  await taken();
  const mine = await taken({ name: "Sari" });
  await page.goto(`/t/${mine.token}`);
  await expect(page.getByRole("heading", { name: "2 orang lagi sebelum kamu" })).toBeVisible();
  await expect(page.getByText("Kira-kira 45–75 menit")).toBeVisible();
});

test("kapster pilihan istirahat: bisa pindah tanpa kehilangan posisi", async ({ page }) => {
  const mine = await taken({ barber: ids.bayu });
  await taken();
  await page.goto(`/t/${mine.token}`);
  must(await admin.from("barbers").update({ status: "break" }).eq("id", ids.bayu).select());
  await expect(page.getByText("Bayu sedang tidak menerima pelanggan. Mau pindah ke siapa saja?")).toBeVisible();
  await page.getByRole("button", { name: "Pindah ke siapa saja" }).click();
  await expect(page.getByRole("heading", { name: "Kamu berikutnya. Merapat ke toko, ya." })).toBeVisible();
  expect((await reload(mine.id)).queued_at).toBe(mine.queued_at);
});

test("membatalkan meminta konfirmasi", async ({ page }) => {
  const mine = await taken();
  await page.goto(`/t/${mine.token}`);
  await page.getByRole("button", { name: "Batalkan nomor" }).click();
  await page.getByRole("button", { name: "Tidak jadi" }).click();
  expect((await reload(mine.id)).status).toBe("waiting");
  await page.getByRole("button", { name: "Batalkan nomor" }).click();
  await page.getByRole("button", { name: "Ya, batalkan" }).click();
  await expect(page.getByRole("heading", { name: "Nomormu sudah dibatalkan." })).toBeVisible();
  await expect(page.getByRole("link", { name: "Ambil nomor baru" })).toBeVisible();
});

test("nomor terlewat diarahkan ke petugas", async ({ page }) => {
  const mine = await taken();
  await callNext();
  must(await (await signInAs("rian")).rpc("transition_ticket", { p_ticket_id: mine.id, p_action: "skip" }));
  await page.goto(`/t/${mine.token}`);
  await expect(
    page.getByRole("heading", { name: "Nomormu terlewat. Temui petugas untuk masuk antrean lagi." }),
  ).toBeVisible();
});

test("putus dan tersambung lagi terlihat jelas", async ({ page, context }) => {
  const mine = await taken();
  await page.goto(`/t/${mine.token}`);
  await expect(page.getByText("Langsung")).toBeVisible();
  await context.setOffline(true);
  await expect(page.getByText(/^Belum tersambung\. Data terakhir pukul \d\d\.\d\d\.$/)).toBeVisible();
  await callNext();
  await context.setOffline(false);
  await expect(page.getByRole("heading", { name: /^Giliranmu\./ })).toBeVisible();
});

test("token asing: 404 dengan jalan keluar", async ({ page }) => {
  const response = await page.goto(`/t/${crypto.randomUUID()}`);
  expect(response?.status()).toBe(404);
  await expect(page.getByRole("link", { name: "Ambil nomor" })).toHaveAttribute("href", "/antre");
});

test("tautan nomor tidak bocor ke mesin pencari atau situs lain", async ({ page }) => {
  const mine = await taken();
  const response = await page.goto(`/t/${mine.token}`);
  expect(response?.headers()["referrer-policy"]).toBe("no-referrer");
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
});

test("nama terpanjang tetap muat di 320px", async ({ page }) => {
  const mine = await taken({ name: "W".repeat(40) });
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto(`/t/${mine.token}`);
  expect(await noHorizontalScroll(page)).toBe(true);
});

test("yang menunggu bisa membuka peta ke toko", async ({ page }) => {
  const mine = await taken();
  const { address } = must(await admin.from("shop_settings").select("address").single());
  await page.goto(`/t/${mine.token}`);
  await expect(page.getByText(address)).toBeVisible();
  const href = await page.getByRole("link", { name: "Buka peta" }).getAttribute("href");
  expect(new URL(href!).searchParams.get("query")).toContain(address);
});

test("yang dipanggil tahu sampai kapan ditunggu", async ({ page }) => {
  const mine = await taken();
  await callNext();
  await page.goto(`/t/${mine.token}`);
  await expect(page.getByText(/^Kamu ditunggu sampai sekitar pukul \d\d\.\d\d\./)).toBeVisible();
  must(await admin.from("tickets").update({ called_at: new Date(Date.now() - 9 * 60_000).toISOString() }).eq("id", mine.id).select());
  await expect(page.getByText("Segera ke kursi. Nomormu bisa dilewati.")).toBeVisible();
});

test("judul halaman nomor berada di isi utama", async ({ page }) => {
  await takeNumber(page);
  await expect(page.getByRole("main").getByRole("heading", { level: 1 })).toHaveCount(1);
});
