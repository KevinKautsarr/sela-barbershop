import { expect, test, type Page } from "@playwright/test";
import { admin, ids, login, must, noHorizontalScroll, reload, resetDb, taken } from "./helpers";

test.beforeEach(() => resetDb());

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
  expect(must(await admin.from("tickets").select("source").single())).toEqual({ source: "staff" });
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

test("pelanggan tanpa HP dipindahkan saat kapster pilihannya pulang", async ({ page }) => {
  await taken({ source: "staff", device: null, barber: ids.rian, name: "Pak Joko" });
  must(await admin.from("barbers").update({ status: "off" }).eq("id", ids.rian).select());
  await login(page, "bayu");
  await expect(page.getByRole("button", { name: "Panggil berikutnya" })).toBeDisabled();
  await expect(waiting(page)).toContainText("Rian sedang tidak menerima pelanggan");
  await page.getByRole("button", { name: "Pindahkan nomor 1 ke siapa saja" }).click();
  await page.getByRole("button", { name: "Panggil berikutnya" }).click();
  await expect(current(page)).toContainText("Pak Joko");
});

test("staf membatalkan nomor yang menunggu setelah konfirmasi", async ({ page }) => {
  const ticket = await taken({ name: "Pak Joko" });
  await login(page, "kasir");
  await page.getByRole("button", { name: "Batalkan nomor 1" }).click();
  expect((await reload(ticket.id)).status).toBe("waiting");
  await page.getByRole("button", { name: "Ya, batalkan" }).click();
  await expect(waiting(page)).not.toContainText("Pak Joko");
  expect((await reload(ticket.id)).status).toBe("cancelled");
});

test("jawaban hilang saat menambah pelanggan tidak membuat nomor ganda", async ({ page }) => {
  await login(page, "kasir");
  await page.getByRole("button", { name: "Tambah pelanggan" }).click();
  await page.getByLabel("Nama pelanggan").fill("Pak Joko");
  let dropped = false;
  await page.route("**/kapster", async (route) => {
    if (route.request().method() !== "POST" || dropped) return route.continue();
    dropped = true;
    await route.fetch();
    await route.abort("connectionreset");
  });
  await page.getByRole("button", { name: "Beri nomor" }).click();
  await expect(page.getByText("Belum berhasil. Coba lagi.")).toBeVisible();
  await page.getByRole("button", { name: "Beri nomor" }).click();
  await expect(page.getByText("Nomor 1 untuk Pak Joko")).toBeVisible();
  expect(must(await admin.from("tickets").select("id"))).toHaveLength(1);
});

test("kapster nonaktif tidak bisa masuk", async ({ page }) => {
  must(await admin.from("barbers").update({ is_active: false }).eq("id", ids.dimas).select());
  await page.goto("/masuk");
  await page.getByLabel("Email").fill("dimas@sela.test");
  await page.getByLabel("Kata sandi").fill(process.env.SEED_STAFF_PASSWORD!);
  await page.getByRole("button", { name: "Masuk" }).click();
  await expect(page.getByText("Akun ini tidak punya akses.")).toBeVisible();
  await page.goto("/kapster");
  await expect(page).toHaveURL(/\/masuk$/);
});

test("pesan untuk staf membicarakan pelanggan, bukan staf", async ({ page }) => {
  const device = crypto.randomUUID();
  const old = await taken({ device, name: "Sari" });
  must(await admin.from("tickets").update({ status: "skipped" }).eq("id", old.id).select());
  await taken({ device, name: "Sari" });
  await login(page, "rian");
  await page.getByRole("button", { name: "Masukkan lagi nomor 1" }).click();
  await expect(page.getByText("Pelanggan ini sudah punya nomor lain yang aktif.")).toBeVisible();
});

test("tebakan kata sandi dibatasi, dan kata sandi benar pun ikut tertahan", async ({ page }) => {
  await admin.from("login_attempts").insert(Array.from({ length: 9 }, () => ({ ip: "lokal" })));
  await page.goto("/masuk");
  const send = async (password: string) => {
    await page.getByLabel("Email").fill("rian@sela.test");
    await page.getByLabel("Kata sandi").fill(password);
    await page.getByRole("button", { name: "Masuk" }).click();
  };
  await send("salah-kesepuluh");
  await expect(page.getByText("Email atau kata sandi belum cocok.")).toBeVisible();
  await send(process.env.SEED_STAFF_PASSWORD!);
  await expect(page.getByText("Terlalu banyak percobaan.")).toBeVisible();
});

test("kursi kosong menampilkan siapa yang akan dipanggil kursi itu", async ({ page }) => {
  await taken({ barber: ids.bayu, name: "Sari" });
  await taken({ name: "Tono" });
  await login(page, "rian");
  await expect(current(page)).toContainText("Tono");
  await expect(current(page)).not.toContainText("Sari");
  await page.getByRole("button", { name: "Panggil berikutnya" }).click();
  await expect(page.getByRole("button", { name: "Mulai" })).toBeVisible();
  await expect(current(page)).toContainText("Tono");
});

test("selesai yang tertekan tidak sengaja bisa diurungkan", async ({ page }) => {
  const ticket = await taken({ name: "Sari" });
  await login(page, "rian");
  await page.getByRole("button", { name: "Panggil berikutnya" }).click();
  await page.getByRole("button", { name: "Mulai" }).click();
  await page.getByRole("button", { name: "Selesai" }).click();
  await expect(page.getByText("Nomor 1 selesai.")).toBeVisible();
  await page.getByRole("button", { name: "Urungkan" }).click();
  await expect(page.getByRole("button", { name: "Selesai" })).toBeVisible();
  await expect(current(page)).toContainText("Sari");
  await expect(page.getByText("Nomor 1 selesai.")).toHaveCount(0);
  expect((await reload(ticket.id)).status).toBe("serving");
});

test("nama pelanggan tanpa HP berhenti di 40 huruf", async ({ page }) => {
  await login(page, "rian");
  await page.getByRole("button", { name: "Tambah pelanggan" }).click();
  const name = page.getByLabel("Nama");
  await name.pressSequentially("a".repeat(45));
  await expect(name).toHaveValue("a".repeat(40));
});

test("kata sandi bisa dilihat sebelum masuk", async ({ page }) => {
  await page.goto("/masuk");
  const password = page.getByLabel("Kata sandi");
  await password.fill("bukan-sandi-asli");
  await page.getByRole("button", { name: "Lihat sandi" }).click();
  await expect(password).toHaveAttribute("type", "text");
  await expect(password).toHaveValue("bukan-sandi-asli");
  await page.getByRole("button", { name: "Tutup sandi" }).click();
  await expect(password).toHaveAttribute("type", "password");
});

test("situs utama tidak punya tombol masuk demo", async ({ page }) => {
  await page.goto("/masuk");
  await expect(page.getByLabel("Kata sandi")).toBeVisible();
  await expect(page.getByRole("button", { name: /Masuk sebagai/ })).toHaveCount(0);
  await expect(page.getByText("Demo: semua data contoh")).toHaveCount(0);
  // Alamatnya diisi di playwright.config.ts.
  test.skip(!process.env.CI, "DEMO_URL hanya diisi untuk hasil build");
  await expect(page.getByRole("link", { name: "Buka demo" })).toHaveAttribute("href", /3\d\d1\/masuk$/);
  await page.goto("/");
  await expect(page.getByRole("link", { name: "Coba demo staf" })).toHaveAttribute("href", /3\d\d1\/masuk$/);
});
