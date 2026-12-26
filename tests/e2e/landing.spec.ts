import { expect, test } from "@playwright/test";
import { admin, ids, must, noHorizontalScroll, resetDb, signInAs, taken, takeNumber } from "./helpers";

test.beforeEach(() => resetDb());

for (const [width, height] of [
  [390, 844],
  [1440, 900],
]) {
  test(`judul, angka, dan tombol terlihat tanpa menggulir di ${width}x${height}`, async ({ page }) => {
    await taken();
    await page.setViewportSize({ width, height });
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1, name: "Potong rambut, tanpa nunggu di tempat." })).toBeInViewport({ ratio: 1 });
    await expect(page.locator(".papan").first()).toBeInViewport({ ratio: 1 });
    await expect(page.getByText("1 orang menunggu", { exact: true })).toBeAttached();
    await expect(page.getByRole("link", { name: "Ambil nomor" }).first()).toBeInViewport({ ratio: 1 });
    expect(await noHorizontalScroll(page)).toBe(true);
  });
}

test("tombol menuju halaman ambil nomor", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Ambil nomor" }).first().click();
  await expect(page).toHaveURL(/\/antre$/);
});

test("saat tutup, tombol diganti jam buka", async ({ page }) => {
  await resetDb({ is_open: false, open_time: "10:00" });
  await page.goto("/");
  await expect(page.getByText("Antrean sedang tutup. Buka lagi pukul 10.00.").first()).toBeVisible();
  await expect(page.getByRole("link", { name: "Ambil nomor" })).toHaveCount(0);
});

test("harga berasal dari database", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByText("Rp45.000")).toBeVisible();
  must(await admin.from("services").update({ price_idr: 52000 }).eq("id", ids.potong).select());
  await page.reload();
  await expect(page.getByText("Rp52.000")).toBeVisible();
});

test("status kapster ikut berubah tanpa muat ulang", async ({ page }) => {
  await page.goto("/");
  const dimas = page.getByRole("region", { name: "Kapster" }).getByRole("listitem").filter({ hasText: "Dimas" });
  await expect(dimas).toContainText("Pilih Dimas");
  await expect(page.getByText("Langsung")).toBeVisible();
  must(await admin.from("barbers").update({ status: "break" }).eq("id", ids.dimas).select());
  await expect(dimas).toContainText("Istirahat");
});

test("jujur sebagai karya portofolio dan judul berurutan", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("contentinfo")).toContainText("barbershop fiktif untuk portofolio");
  const levels = await page.locator("h1, h2, h3").evaluateAll((all) => all.map((h) => Number(h.tagName[1])));
  expect(levels[0]).toBe(1);
  expect(levels.filter((l) => l === 1)).toHaveLength(1);
  for (let i = 1; i < levels.length; i++) expect(levels[i] - levels[i - 1]).toBeLessThanOrEqual(1);
});

test("muat di 320px", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto("/");
  expect(await noHorizontalScroll(page)).toBe(true);
});

test("tombol penutup rata dengan tepi isi di layar lebar", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  const right = async (l: ReturnType<typeof page.getByRole>) => l.evaluate((el) => Math.round(el.getBoundingClientRect().right));
  expect(await right(page.getByRole("link", { name: "Ambil nomor" }).last())).toBe(
    await right(page.getByRole("region", { name: "Kapster" }).getByRole("list")),
  );
});

test("menekan layanan atau kapster langsung memilihnya di halaman antre", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("region", { name: "Layanan dan harga" }).getByRole("link", { name: /Cukur jenggot/ }).click();
  await expect(page.getByRole("radio", { name: /^Cukur jenggot/ })).toBeChecked();
  await expect(page.getByRole("radio", { name: /^Siapa saja/ })).toBeChecked();
  await page.goto("/");
  await page.getByRole("link", { name: "Pilih Bayu" }).click();
  await expect(page.getByRole("radio", { name: /^Bayu/ })).toBeChecked();
});

test("papan skor di hero menampilkan nomor di setiap kursi", async ({ page }) => {
  await taken({ name: "Budi Rahasia" });
  await page.goto("/");
  const board = page.getByRole("list", { name: "Semua kursi" });
  await expect(board.getByRole("listitem")).toHaveCount(3);
  await expect(page.getByText("Langsung")).toBeVisible();
  must(await (await signInAs("rian")).rpc("call_next", { p_barber_id: ids.rian }));
  await expect(board.getByRole("listitem").filter({ hasText: "Rian" })).toContainText(/1\s*Dipanggil/);
  expect(await page.content()).not.toContain("Budi Rahasia");
});

test("saat tutup, papan tidak menjanjikan layanan", async ({ page }) => {
  await resetDb({ is_open: false, open_time: "10:00" });
  await page.goto("/");
  await expect(page.getByRole("list", { name: "Semua kursi" }).getByRole("listitem").first()).toContainText("Tutup");
  await expect(page.getByText(/Dilayani dalam/)).toHaveCount(0);
  await expect(page.getByText("Siap", { exact: true })).toHaveCount(0);
});

test("yang sudah punya nomor ditawari nomornya, bukan nomor baru", async ({ page }) => {
  await takeNumber(page);
  const url = page.url();
  await page.goto("/");
  await expect(page.getByRole("link", { name: "Ambil nomor" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: /^Pilih / })).toHaveCount(0);
  await page.getByRole("link", { name: "Lihat nomormu" }).first().click();
  await expect(page).toHaveURL(url);
});

test("semua foto termuat, punya keterangan, dan diakui sebagai ilustrasi", async ({ page }) => {
  await page.goto("/");
  const photos = page.getByRole("main").getByRole("img");
  await expect(photos).toHaveCount(4);
  for (const photo of await photos.all()) {
    await photo.scrollIntoViewIfNeeded();
    await expect.poll(() => photo.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
    expect(await photo.getAttribute("alt")).toBeTruthy();
  }
  await expect(page.getByText("Foto hanya ilustrasi gaya potongan.")).toBeVisible();
  await expect(page.getByRole("contentinfo")).toContainText("ilustrasi buatan AI");
});

test("kapster dengan keahlian lain tampil tanpa foto", async ({ page }) => {
  must(await admin.from("barbers").update({ specialty: "Warna" }).eq("id", ids.dimas).select());
  try {
    await page.goto("/");
    const barbers = page.getByRole("region", { name: "Kapster" });
    await expect(barbers).toContainText("Warna");
    await expect(barbers.getByRole("img")).toHaveCount(2);
  } finally {
    await admin.from("barbers").update({ specialty: "Rambut keriting" }).eq("id", ids.dimas).select();
  }
});

test("status kursi cukup di papan; daftar kapster hanya menyebut yang tidak bisa dipilih", async ({ page }) => {
  await taken({ barber: ids.rian });
  must(await (await signInAs("rian")).rpc("call_next", { p_barber_id: ids.rian }));
  must(await admin.from("barbers").update({ status: "break" }).eq("id", ids.dimas).select());
  await page.goto("/");
  await expect(page.getByRole("list", { name: "Semua kursi" })).toContainText("Dipanggil");
  const barbers = page.getByRole("region", { name: "Kapster" }).getByRole("listitem");
  await expect(barbers.filter({ hasText: "Rian" })).not.toContainText("nomor 1");
  await expect(barbers.filter({ hasText: "Rian" }).getByRole("link", { name: "Pilih Rian" })).toBeVisible();
  await expect(barbers.filter({ hasText: "Dimas" })).toContainText("Istirahat");
});
