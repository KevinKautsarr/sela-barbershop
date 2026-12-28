import { expect, test, type Page } from "@playwright/test";
import { admin, ids, must, noHorizontalScroll, reload, resetDb, staffPage, taken } from "./helpers";

test.beforeEach(() => resetDb());

const row = (page: Page, name: string) => page.getByRole("form", { name, exact: true });

/** Di HP baris yang sudah ada tampil ringkas sampai ditekan. */
async function openRow(page: Page, name: string) {
  const toggle = page.getByRole("button", { name: `Ubah ${name}`, exact: true });
  await expect(async () => {
    if (await toggle.isVisible()) await toggle.click();
    await expect(row(page, name).getByLabel("Nama")).toBeVisible({ timeout: 500 });
  }).toPass();
  return row(page, name);
}

for (const who of ["kasir", "rian"] as const) {
  test(`${who} tidak bisa membuka pengaturan`, async ({ browser }) => {
    const page = await staffPage(browser, who);
    for (const path of ["", "/layanan", "/produk", "/kapster", "/toko", "/qr"]) {
      expect((await page.goto(`/kelola${path}`))!.status()).toBe(404);
    }
    await page.context().close();
  });
}

test("tanpa login diarahkan ke halaman masuk", async ({ page }) => {
  await page.goto("/kelola/toko");
  await expect(page).toHaveURL(/\/masuk$/);
});

test.describe("sebagai pemilik", () => {
  let owner: Page;
  test.beforeEach(async ({ browser }) => {
    owner = await staffPage(browser, "owner");
  });
  test.afterEach(() => owner.context().close());

  test("harga baru berlaku untuk nomor baru, nomor lama tetap", async ({ page }) => {
    const old = await taken();
    await owner.goto("/kelola");
    await expect(owner).toHaveURL(/\/kelola\/layanan$/);
    const potong = await openRow(owner, "Potong");
    await potong.getByLabel("Harga").fill("50.000");
    await potong.getByRole("button", { name: "Simpan" }).click();
    await expect(potong.getByText("Tersimpan")).toBeVisible();
    await page.goto("/antre");
    await expect(page.getByRole("radio", { name: /^Potong 30/ })).toHaveAccessibleName(/Rp50\.000/);
    await page.goto(`/t/${old.token}`);
    await expect(page.getByText("Rp45.000")).toBeVisible();
  });

  test("angka yang tidak masuk akal ditolak di inputnya", async () => {
    await owner.goto("/kelola/layanan");
    const potong = await openRow(owner, "Potong");
    const save = potong.getByRole("button", { name: "Simpan" });
    for (const [field, value, message] of [
      ["Harga", "-1", "Isi harga antara Rp0 dan Rp10.000.000."],
      ["Durasi", "0", "Isi durasi antara 5 dan 240 menit."],
      ["Durasi", "241", "Isi durasi antara 5 dan 240 menit."],
      ["Nama", "   ", "Isi nama layanan, maksimal 60 karakter."],
    ]) {
      const input = potong.getByLabel(field);
      const before = await input.inputValue();
      await input.fill(value);
      await save.click();
      await expect(potong.getByText(message)).toBeVisible();
      await expect(input).toHaveValue(value);
      await expect(input).toBeFocused();
      await input.fill(before);
    }
    const saved = must(await admin.from("services").select("name, price_idr, duration_min").eq("id", ids.potong).single());
    expect(saved).toEqual({ name: "Potong", price_idr: 45000, duration_min: 30 });
  });

  test("layanan nonaktif hilang dari pelanggan tanpa menghapus riwayat", async ({ page }) => {
    const old = await taken();
    await owner.goto("/kelola/layanan");
    const potong = await openRow(owner, "Potong");
    await potong.getByLabel("Aktif").uncheck();
    await potong.getByRole("button", { name: "Simpan" }).click();
    await expect(potong.getByText("Tersimpan")).toBeVisible();
    await expect(owner.getByRole("button", { name: /hapus/i })).toHaveCount(0);
    await page.goto("/antre");
    await expect(page.getByRole("radio", { name: /^Potong \+ cuci/ })).toBeVisible();
    await expect(page.getByRole("radio", { name: /^Potong 30/ })).toHaveCount(0);
    expect((await reload(old.id)).status).toBe("waiting");
  });

  test("menambah layanan", async ({ page }) => {
    await owner.goto("/kelola/layanan");
    const baru = row(owner, "Layanan baru");
    await baru.getByLabel("Nama").fill("Warna");
    await baru.getByLabel("Durasi").fill("90");
    await baru.getByLabel("Harga").fill("150000");
    await baru.getByRole("button", { name: "Tambah" }).click();
    await expect(row(owner, "Warna")).toContainText("90 menit, Rp150.000");
    await expect(baru.getByLabel("Nama")).toHaveValue("");
    await page.goto("/antre");
    await expect(page.getByText("Rp150.000")).toBeVisible();
  });

  test("kursi yang sudah dipakai ditolak dengan nama pemakainya", async () => {
    await owner.goto("/kelola/kapster");
    const rian = await openRow(owner, "Rian");
    await rian.getByLabel("Kursi").fill("2");
    await rian.getByRole("button", { name: "Simpan" }).click();
    await expect(rian.getByText("Kursi 2 sudah dipakai Bayu.")).toBeVisible();
    expect(must(await admin.from("barbers").select("chair_no").eq("id", ids.rian).single())).toEqual({ chair_no: 1 });
  });

  test("kapster yang sedang memegang pelanggan tidak bisa dinonaktifkan", async () => {
    const ticket = await taken();
    must(await admin.from("tickets").update({ status: "serving", barber_id: ids.rian, started_at: new Date().toISOString() }).eq("id", ticket.id).select());
    await owner.goto("/kelola/kapster");
    const rian = await openRow(owner, "Rian");
    await rian.getByLabel("Aktif").uncheck();
    await rian.getByRole("button", { name: "Simpan" }).click();
    await expect(rian.getByText("Rian masih memegang nomor 1. Selesaikan dulu.")).toBeVisible();
    expect(must(await admin.from("barbers").select("is_active").eq("id", ids.rian).single())).toEqual({ is_active: true });
  });

  test("menutup antrean berlaku saat itu juga", async ({ page }) => {
    await owner.goto("/kelola/toko");
    await owner.getByRole("button", { name: "Tutup antrean" }).click();
    await expect(owner.getByRole("button", { name: "Buka antrean" })).toBeVisible();
    await page.goto("/antre");
    await expect(page.getByText("Antrean sedang tutup. Buka lagi pukul 00.00.")).toBeVisible();
  });

  test("jam buka harus sebelum jam tutup", async () => {
    await owner.goto("/kelola/toko");
    const save = owner.getByRole("button", { name: "Simpan" });
    // Tombol baru aktif setelah halaman siap menerima perubahan.
    await expect(async () => {
      await owner.getByLabel("Jam buka").fill("09:00");
      await owner.getByLabel("Jam buka").fill("10:00");
      await expect(save).toBeEnabled({ timeout: 500 });
    }).toPass();
    await owner.getByLabel("Jam tutup").fill("10:00");
    await save.click();
    await expect(owner.getByText("Jam tutup harus setelah jam buka.")).toBeVisible();
    await owner.getByLabel("Jam tutup").fill("21:00");
    await owner.getByRole("button", { name: "Simpan" }).click();
    await expect(owner.getByText("Tersimpan")).toBeVisible();
    expect(must(await admin.from("shop_settings").select("open_time, close_time").single())).toEqual({ open_time: "10:00:00", close_time: "21:00:00" });
  });

  test("hanya poster yang tercetak, satu halaman A4", async () => {
    await owner.goto("/kelola/qr");
    await owner.emulateMedia({ media: "print" });
    await expect(owner.getByText("Scan untuk ambil nomor")).toBeVisible();
    await expect(owner.getByRole("navigation")).toBeHidden();
    await expect(owner.getByRole("button", { name: "Cetak poster" })).toBeHidden();
    const qr = await owner.getByRole("img", { name: "QR untuk mengambil nomor" }).boundingBox();
    expect(qr!.width).toBeGreaterThanOrEqual((9 / 2.54) * 96);
    const pdf = (await owner.pdf({ preferCSSPageSize: true, printBackground: true })).toString("latin1");
    expect(pdf.match(/\/Type\s*\/Page\b/g)).toHaveLength(1);
  });

  test("di HP daftar tampil ringkas, dan yang belum disimpan tetap ditandai", async () => {
    await owner.goto("/kelola/layanan");
    await expect(row(owner, "Potong")).toContainText("30 menit, Rp45.000");
    await expect(row(owner, "Potong").getByLabel("Harga")).toBeHidden();
    const potong = await openRow(owner, "Potong");
    await potong.getByLabel("Harga").fill("50.000");
    await potong.getByRole("button", { name: "Tutup Potong" }).click();
    await expect(potong.getByLabel("Harga")).toBeHidden();
    await expect(potong).toContainText("Belum disimpan");
  });

  test("di layar lebar semua isian langsung terlihat", async () => {
    await owner.setViewportSize({ width: 1280, height: 800 });
    await owner.goto("/kelola/layanan");
    await expect(row(owner, "Potong").getByLabel("Harga")).toBeVisible();
    await expect(owner.getByRole("button", { name: "Ubah Potong" })).toBeHidden();
  });

  test("semua tab muat di 320px", async () => {
    await owner.setViewportSize({ width: 320, height: 700 });
    for (const path of ["layanan", "kapster", "toko", "qr"]) {
      await owner.goto(`/kelola/${path}`);
      expect(await noHorizontalScroll(owner), path).toBe(true);
    }
  });
});
