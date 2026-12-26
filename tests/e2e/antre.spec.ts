import { expect, test, type Locator, type Page } from "@playwright/test";
import { admin, ids, must, noHorizontalScroll, resetDb, taken, takeNumber } from "./helpers";

test.beforeEach(() => resetDb());

const tickets = async () => must(await admin.from("tickets").select("*").order("number"));

test("mengambil nomor dengan pilihan bawaan", async ({ page }) => {
  await takeNumber(page);
  const rows = await tickets();
  expect(rows).toHaveLength(1);
  expect(rows[0]).toMatchObject({ number: 1, customer_name: "Budi", service_id: ids.potong, preferred_barber_id: null, source: "qr" });
});

test("pilihan layanan, kapster, WA, dan catatan tersimpan", async ({ page }) => {
  await page.goto("/antre");
  await page.getByRole("radio", { name: /Potong \+ cuci/ }).check();
  await page.getByRole("radio", { name: /Bayu/ }).check();
  await page.getByLabel("Nama panggilan").fill("Sari");
  await page.getByText("Tambah WhatsApp atau catatan").click();
  await page.getByLabel("Nomor WhatsApp").fill("0812 3456 7890");
  await page.getByLabel("Catatan model rambut").fill("poni jangan pendek");
  await page.getByRole("button", { name: "Ambil nomor" }).click();
  await page.waitForURL(/\/t\//);
  expect((await tickets())[0]).toMatchObject({
    service_id: ids.potongCuci,
    preferred_barber_id: ids.bayu,
    phone: "6281234567890",
    note: "poni jangan pendek",
  });
});

test("ketukan ganda hanya membuat satu nomor", async ({ page }) => {
  await page.goto("/antre");
  await page.getByLabel("Nama panggilan").fill("Budi");
  await page.getByRole("button", { name: "Ambil nomor" }).dblclick();
  await page.waitForURL(/\/t\//);
  expect(await tickets()).toHaveLength(1);
});

test("kirim ulang setelah jawaban hilang sampai ke nomor yang sama", async ({ page }) => {
  await page.goto("/antre");
  await page.getByLabel("Nama panggilan").fill("Budi");
  let dropped = false;
  await page.route("**/antre", async (route) => {
    if (route.request().method() !== "POST" || dropped) return route.continue();
    dropped = true;
    await route.fetch({ maxRedirects: 0 }); // server sudah memproses
    await route.abort("connectionreset"); // HP tidak pernah menerima jawabannya
  });
  await page.getByRole("button", { name: "Ambil nomor" }).click();
  await expect(page.getByText("Belum berhasil. Coba lagi.")).toBeVisible();
  await expect(page.getByLabel("Nama panggilan")).toHaveValue("Budi");
  await page.getByRole("button", { name: "Ambil nomor" }).click();
  await page.waitForURL(/\/t\//);
  const rows = await tickets();
  expect(rows).toHaveLength(1);
  expect(page.url()).toContain(rows[0].token);
});

test("yang sudah punya nomor diarahkan ke nomornya", async ({ page }) => {
  await takeNumber(page);
  const url = page.url();
  await page.goto("/antre");
  await expect(page.getByRole("button", { name: "Ambil nomor" })).toHaveCount(0);
  await page.getByRole("link", { name: "Lihat nomormu" }).click();
  await expect(page).toHaveURL(url);
});

test("kesalahan isian ditunjuk tanpa menghapus pilihan", async ({ page }) => {
  await page.goto("/antre");
  await page.getByRole("radio", { name: /Cukur jenggot/ }).check();
  await page.getByText("Tambah WhatsApp atau catatan").click();
  await page.getByLabel("Nomor WhatsApp").fill("12345");
  await page.getByRole("button", { name: "Ambil nomor" }).click();

  const name = page.getByLabel("Nama panggilan");
  await expect(name).toHaveAccessibleDescription(/Isi nama panggilan, maksimal 40 karakter\./);
  await expect(name).toBeFocused();
  await expect(page.getByText("Nomor WhatsApp belum benar. Contoh: 0812 3456 7890.")).toBeVisible();
  await expect(page.getByRole("radio", { name: /Cukur jenggot/ })).toBeChecked();
  expect(await tickets()).toHaveLength(0);
});

test("kapster istirahat tidak bisa dipilih", async ({ page }) => {
  must(await admin.from("barbers").update({ status: "break" }).eq("id", ids.bayu).select());
  await page.goto("/antre");
  await expect(page.getByRole("radio", { name: /Bayu.*Istirahat/ })).toBeDisabled();
});

test("kapster yang istirahat setelah dipilih tidak diam-diam diganti", async ({ page }) => {
  await page.goto("/antre");
  await page.getByRole("radio", { name: /Bayu/ }).check();
  await page.getByLabel("Nama panggilan").fill("Budi");
  must(await admin.from("barbers").update({ status: "break" }).eq("id", ids.bayu).select());
  await page.getByRole("button", { name: "Ambil nomor" }).click();
  await expect(page.getByText("Kapster ini sedang tidak menerima pelanggan. Pilih yang lain.")).toBeVisible();
  expect(await tickets()).toHaveLength(0);
});

test("saat tutup dan saat penuh, form tidak ditampilkan", async ({ page }) => {
  await resetDb({ is_open: false, open_time: "10:00", close_time: "21:00" });
  await page.goto("/antre");
  await expect(page.getByText("Antrean sedang tutup. Buka lagi pukul 10.00.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Ambil nomor" })).toHaveCount(0);

  await resetDb({ max_waiting: 1 });
  await taken();
  await page.goto("/antre");
  await expect(page.getByText("Antrean penuh untuk saat ini. Coba lagi sebentar lagi.")).toBeVisible();
});

test("jumlah menunggu bergerak tanpa muat ulang", async ({ page }) => {
  await page.goto("/antre");
  await expect(page.getByText("Langsung")).toBeVisible();
  await taken();
  await expect(page.getByText("1 menunggu", { exact: true })).toBeAttached();
});

test("muat di layar 320px", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto("/antre");
  expect(await noHorizontalScroll(page)).toBe(true);
});

test("pilihan sebelum JavaScript selesai dimuat tetap terkirim", async ({ page }) => {
  let release = () => {};
  const loaded = new Promise<void>((resolve) => (release = resolve));
  await page.route(/\/_next\/static\/.*\.js/, async (route) => {
    await loaded;
    await route.continue();
  });
  await page.goto("/antre", { waitUntil: "commit" });
  await page.getByRole("radio", { name: /^Cukur jenggot/ }).check();
  await page.getByRole("radio", { name: /^Bayu/ }).check();
  await page.getByLabel("Nama panggilan").fill("Sari");
  release();
  await expect(page.getByText("Langsung")).toBeVisible();
  await expect(page.getByRole("radio", { name: /^Cukur jenggot/ })).toBeChecked();
  await expect(page.getByRole("radio", { name: /^Bayu/ })).toBeChecked();
  await page.getByRole("button", { name: "Ambil nomor" }).click();
  await page.waitForURL(/\/t\//);
  expect(must(await admin.from("tickets").select("customer_name, service_id, preferred_barber_id").single())).toEqual({
    customer_name: "Sari",
    service_id: ids.cukurJenggot,
    preferred_barber_id: ids.bayu,
  });
});

test("jawaban hilang saat slot terakhir: tetap bisa sampai ke nomornya", async ({ page }) => {
  await resetDb({ max_waiting: 1 });
  await page.goto("/antre");
  await expect(page.getByText("Langsung")).toBeVisible();
  await page.getByLabel("Nama panggilan").fill("Budi");
  let dropped = false;
  await page.route("**/antre", async (route) => {
    if (route.request().method() !== "POST" || dropped) return route.continue();
    dropped = true;
    await route.fetch({ maxRedirects: 0 });
    await route.abort("connectionreset");
  });
  const button = page.getByRole("button", { name: "Ambil nomor" });
  await button.click();
  await expect(page.getByText("Belum berhasil. Coba lagi.")).toBeVisible();
  // Tunggu kabar "penuh" sampai ke layar ini.
  await expect(page.getByText("1 menunggu", { exact: true })).toBeAttached();
  await button.click();
  await page.waitForURL(/\/t\//);
  expect(await tickets()).toHaveLength(1);
});

test("ketukan sebelum JavaScript dimuat tetap memberi nomor, tanpa data di URL", async ({ page }) => {
  await page.route(/\/_next\/static\/.*\.js/, () => {});
  await page.goto("/antre", { waitUntil: "commit" });
  await page.getByRole("radio", { name: /^Bayu/ }).check();
  await page.getByText("Tambah WhatsApp atau catatan").click();
  await page.getByLabel("Nomor WhatsApp").fill("123");
  await page.getByLabel("Nama panggilan").fill("Sari");
  await page.getByRole("button", { name: "Ambil nomor" }).click({ noWaitAfter: true });
  await expect(page.getByText("Nomor WhatsApp belum benar. Contoh: 0812 3456 7890.")).toBeVisible();
  expect(new URL(page.url()).search).toBe("");
  await expect(page.getByLabel("Nama panggilan")).toHaveValue("Sari");
  await expect(page.getByRole("radio", { name: /^Bayu/ })).toBeChecked();
  await page.getByLabel("Nomor WhatsApp").fill("0812 3456 7890");
  await page.getByRole("button", { name: "Ambil nomor" }).click({ noWaitAfter: true });
  await page.waitForURL(/\/t\/[0-9a-f-]{36}$/, { waitUntil: "commit" });
  expect((await tickets())[0]).toMatchObject({ customer_name: "Sari", preferred_barber_id: ids.bayu, phone: "6281234567890" });
});

test("kesalahan pilihan kapster dibawa ke hadapan pelanggan", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 500 });
  await page.goto("/antre");
  await expect(page.getByText("Langsung")).toBeVisible();
  await page.getByRole("radio", { name: /^Bayu/ }).check();
  await page.getByLabel("Nama panggilan").fill("Sari");
  must(await admin.from("barbers").update({ status: "break" }).eq("id", ids.bayu).select());
  await expect(page.getByRole("radio", { name: /^Bayu/ })).toBeDisabled();
  await page.getByRole("button", { name: "Ambil nomor" }).click();
  await expect(page.getByRole("group", { name: "Kapster" })).toBeFocused();
  await expect(page.getByRole("alert").filter({ hasText: "Kapster ini sedang tidak menerima pelanggan" })).toBeInViewport({ ratio: 1 });
});

test("nama tak terlihat ditunjuk di isiannya", async ({ page }) => {
  await page.goto("/antre");
  await page.getByLabel("Nama panggilan").fill("\u200b");
  await page.getByRole("button", { name: "Ambil nomor" }).click();
  await expect(page.getByText("Isi nama panggilan, maksimal 40 karakter.")).toBeVisible();
  await expect(page.getByLabel("Nama panggilan")).toBeFocused();
});

test("ringkasan di atas tombol mengikuti pilihan", async ({ page }) => {
  await page.goto("/antre");
  const summary = page.getByTestId("ringkasan");
  await expect(summary).toContainText("Potong, siapa saja");
  await expect(summary).toContainText("Rp45.000");
  await page.getByRole("radio", { name: /^Potong \+ cuci/ }).check();
  await page.getByRole("radio", { name: /^Bayu/ }).check();
  await expect(summary).toContainText("Potong + cuci, Bayu");
  await expect(summary).toContainText("Rp55.000");
});

test("tautan dengan pilihan yang tidak dikenal atau tidak siap memakai bawaan", async ({ page }) => {
  must(await admin.from("barbers").update({ status: "break" }).eq("id", ids.bayu).select());
  await page.goto(`/antre?layanan=ngawur&kapster=${ids.bayu}`);
  await expect(page.getByRole("radio", { name: /^Potong 30/ })).toBeChecked();
  await expect(page.getByRole("radio", { name: /^Siapa saja/ })).toBeChecked();
});

/** Bilah bawah menutupi sebagian layar; yang di baliknya tidak terbaca. */
async function aboveBar(page: Page, target: Locator) {
  const [box, bar] = await Promise.all([target.boundingBox(), page.getByTestId("ringkasan").locator("..").boundingBox()]);
  return box!.y >= 0 && box!.y + box!.height <= bar!.y;
}

test("nama kosong: isian dan pesannya tidak tertutup bilah bawah", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 664 });
  await page.goto("/antre");
  await expect(page.getByText("Langsung")).toBeVisible();
  // Posisi gulir saat isian nama persis berada di balik bilah.
  await page.getByLabel("Nama panggilan").evaluate((el) => scrollBy(0, el.getBoundingClientRect().top - innerHeight + 60));
  await page.getByRole("button", { name: "Ambil nomor" }).click();
  await expect(page.getByLabel("Nama panggilan")).toBeFocused();
  await expect.poll(() => aboveBar(page, page.getByLabel("Nama panggilan"))).toBe(true);
  await expect.poll(() => aboveBar(page, page.getByText("Isi nama panggilan, maksimal 40 karakter."))).toBe(true);
});

for (const height of [844, 664]) {
  test(`fokus keyboard tidak pernah tertutup bilah bawah di tinggi ${height}`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height });
    await page.goto("/antre");
    await expect(page.getByText("Langsung")).toBeVisible();
    for (const target of [page.getByRole("radio", { name: /^Potong 30/ }), page.getByRole("radio", { name: /^Siapa saja/ }), page.getByLabel("Nama panggilan"), page.getByText("Tambah WhatsApp atau catatan")]) {
      do await page.keyboard.press("Tab");
      while (!(await target.evaluate((el) => el === document.activeElement)));
      await expect.poll(() => aboveBar(page, target)).toBe(true);
    }
  });
}

test("semua kapster pulang: nomor tidak bisa diambil, juga dari form yang sudah terbuka", async ({ page }) => {
  await page.goto("/antre");
  await expect(page.getByText("Langsung")).toBeVisible();
  await page.route("**/api/queue", (route) => route.abort());
  await page.getByLabel("Nama panggilan").fill("Budi");
  must(await admin.from("barbers").update({ status: "off" }).gte("chair_no", 0).select());
  await page.getByRole("button", { name: "Ambil nomor" }).click();
  await expect(page.getByText("Belum ada kapster yang bertugas. Coba lagi sebentar lagi.")).toBeVisible();
  expect(await tickets()).toHaveLength(0);
  await page.goto("/antre");
  await expect(page.getByText("Belum ada kapster yang bertugas. Coba lagi sebentar lagi.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Ambil nomor" })).toHaveCount(0);
});

test("semua kapster istirahat: siapa saja tidak dijanjikan paling cepat", async ({ page }) => {
  must(await admin.from("barbers").update({ status: "break" }).gte("chair_no", 0).select());
  await page.goto("/antre");
  await expect(page.getByRole("radio", { name: /^Siapa saja/ })).toHaveAccessibleName(/Belum ada kapster yang siap/);
  await expect(page.getByText("Paling cepat")).toHaveCount(0);
});

test("saat tutup tidak ada perkiraan dilayani", async ({ page }) => {
  await resetDb({ is_open: false });
  await page.goto("/antre");
  await expect(page.getByText("Antrean sedang tutup", { exact: true })).toBeVisible();
  await expect(page.getByText(/Dilayani dalam/)).toHaveCount(0);
});

test("nama berhenti di 40 huruf, sama dengan aturan di database", async ({ page }) => {
  await page.goto("/antre");
  const name = page.getByLabel("Nama");
  await name.pressSequentially("a".repeat(45));
  await expect(name).toHaveValue("a".repeat(40));
});
