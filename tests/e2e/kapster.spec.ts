import { expect, test, type Page } from "@playwright/test";
import { admin, ids, must, noHorizontalScroll, reload, resetDb, taken, type StaffLogin } from "./helpers";

test.beforeEach(() => resetDb());

async function login(page: Page, who: StaffLogin) {
  await page.goto("/masuk");
  await page.getByLabel("Email").fill(`${who}@sela.test`);
  await page.getByLabel("Kata sandi").fill(process.env.SEED_STAFF_PASSWORD!);
  await page.getByRole("button", { name: "Masuk" }).click();
  await page.waitForURL("**/kapster");
}
const current = (page: Page) => page.getByRole("region", { name: "Pelanggan sekarang" });
const waiting = (page: Page) => page.getByRole("region", { name: "Menunggu" });

test("tanpa login tidak ada yang terbuka", async ({ page, request }) => {
  await page.goto("/kapster");
  await expect(page).toHaveURL(/\/masuk$/);
  expect((await request.get("/api/staff/queue")).status()).toBe(401);
});

test("kata sandi salah diberi tahu tanpa menghapus email", async ({ page }) => {
  await page.goto("/masuk");
  await page.getByLabel("Email").fill("rian@sela.test");
  await page.getByLabel("Kata sandi").fill("salah-sekali-ini");
  await page.getByRole("button", { name: "Masuk" }).click();
  await expect(page.getByText("Email atau kata sandi belum cocok.")).toBeVisible();
  await expect(page.getByLabel("Email")).toHaveValue("rian@sela.test");
});

test("memanggil, memulai, dan menyelesaikan", async ({ page }) => {
  const ticket = await taken({ name: "Sari", note: "fade tipis", phone: "6281234567890" });
  await login(page, "rian");
  await page.getByRole("button", { name: "Panggil berikutnya" }).click();
  await expect(current(page)).toContainText("Sari");
  await expect(current(page)).toContainText("fade tipis");
  await expect(current(page).getByRole("link", { name: /WhatsApp/ })).toHaveAttribute("href", "https://wa.me/6281234567890");
  await page.getByRole("button", { name: "Mulai" }).click();
  await page.getByRole("button", { name: "Selesai" }).click();
  await expect(page.getByRole("button", { name: "Panggil berikutnya" })).toBeVisible();
  expect(await reload(ticket.id)).toMatchObject({ status: "done", barber_id: ids.rian });
});

test("antrean kosong, lalu nomor baru muncul sendiri", async ({ page }) => {
  await login(page, "rian");
  await expect(page.getByText("Belum ada yang menunggu. Nomor baru muncul di sini.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Panggil berikutnya" })).toBeDisabled();
  await expect(page.getByText("Langsung")).toBeVisible();
  await taken({ name: "Sari" });
  await expect(waiting(page)).toContainText("Sari");
  await expect(page.getByRole("button", { name: "Panggil berikutnya" })).toBeEnabled();
});

test("salah panggil bisa dikembalikan ke posisi semula", async ({ page }) => {
  await taken({ name: "Sari" });
  await taken({ name: "Tono" });
  await login(page, "rian");
  await page.getByRole("button", { name: "Panggil berikutnya" }).click();
  await page.getByRole("button", { name: "Kembalikan" }).click();
  await expect(waiting(page).getByRole("listitem").first()).toContainText("Sari");
});

test("yang belum datang dilewati, lalu bisa dimasukkan lagi", async ({ page }) => {
  const ticket = await taken({ name: "Sari" });
  await login(page, "rian");
  await page.getByRole("button", { name: "Panggil berikutnya" }).click();
  await expect(page.getByRole("button", { name: "Belum datang" })).toBeVisible();
  await expect(page.getByText(/Sudah dipanggil/)).toHaveCount(0);
  must(await admin.from("tickets").update({ called_at: new Date(Date.now() - 6 * 60_000).toISOString() }).eq("id", ticket.id).select());
  await expect(page.getByText("Sudah dipanggil 6 menit.")).toBeVisible();
  await page.getByRole("button", { name: "Belum datang" }).click();
  await page.getByRole("button", { name: "Masukkan lagi nomor 1" }).click();
  await expect(waiting(page)).toContainText("Sari");
});

test("nomor yang sudah berubah ditolak dengan penjelasan", async ({ page }) => {
  const ticket = await taken({ name: "Sari" });
  await login(page, "rian");
  await page.getByRole("button", { name: "Panggil berikutnya" }).click();
  await expect(page.getByRole("button", { name: "Mulai" })).toBeVisible();
  // Tahan pembaruan supaya layar masih memperlihatkan keadaan lama.
  await page.route("**/api/staff/queue", (route) => route.abort());
  must(await admin.rpc("cancel_ticket", { p_token: ticket.token }));
  await page.getByRole("button", { name: "Mulai" }).click();
  await expect(page.getByText("Status nomor ini sudah berubah. Lihat data terbaru.")).toBeVisible();
  await page.unroute("**/api/staff/queue");
});

test("istirahat menghentikan panggilan", async ({ page }) => {
  await taken();
  await login(page, "rian");
  await page.getByRole("radio", { name: "Istirahat" }).check();
  await expect(page.getByRole("button", { name: "Panggil berikutnya" })).toBeDisabled();
  await expect(page.getByText("Ubah status ke Siap untuk memanggil.")).toBeVisible();
});

test("kapster hanya melihat kursinya; kasir memilih kapster", async ({ page }) => {
  await taken({ barber: ids.bayu, name: "Sari" });
  await login(page, "rian");
  await expect(page.getByLabel("Bertindak untuk")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Panggil berikutnya" })).toBeDisabled();
  await page.getByRole("button", { name: "Keluar" }).click();
  await page.waitForURL("**/masuk");

  await login(page, "kasir");
  await page.getByLabel("Bertindak untuk").selectOption({ label: "Bayu (Kursi 2)" });
  await page.getByRole("button", { name: "Panggil berikutnya" }).click();
  await expect(current(page)).toContainText("Sari");
});

test("menambah pelanggan tanpa HP dan menyebutkan nomornya", async ({ page }) => {
  await login(page, "kasir");
  await page.getByRole("button", { name: "Tambah pelanggan" }).click();
  await page.getByLabel("Nama pelanggan").fill("Pak Joko");
  await page.getByRole("button", { name: "Beri nomor" }).click();
  await expect(page.getByRole("region", { name: "Tambah pelanggan" }).getByRole("status")).toContainText("Nomor 1 untuk Pak Joko");
  await expect(waiting(page)).toContainText("Pak Joko");
  expect(must(await admin.from("tickets").select("source, device_id").single())).toEqual({ source: "staff", device_id: null });
});

test("nama terpanjang muat di 360px dan tombol utama 72px", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await taken({ name: "W".repeat(40) });
  await login(page, "rian");
  await expect(waiting(page)).toContainText("W".repeat(40));
  expect(await noHorizontalScroll(page)).toBe(true);
  const button = page.getByRole("button", { name: "Panggil berikutnya" });
  expect((await button.boundingBox())!.height).toBeGreaterThanOrEqual(72);
  await expect(button).toBeInViewport();
  await button.click();
  await expect(current(page)).toContainText("W".repeat(40));
  expect(await noHorizontalScroll(page)).toBe(true);
});
