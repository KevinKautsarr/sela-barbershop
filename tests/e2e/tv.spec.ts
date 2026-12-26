import { expect, test } from "@playwright/test";
import { admin, ids, must, resetDb, signInAs, taken } from "./helpers";

test.beforeEach(() => resetDb());
test.use({ viewport: { width: 1920, height: 1080 }, isMobile: false, hasTouch: false });

const call = async (login: "rian" | "bayu", id: string) =>
  must(await (await signInAs(login)).rpc("call_next", { p_barber_id: id }));

test("nomor yang dipanggil muncul besar tanpa nama pelanggan", async ({ page }) => {
  await taken({ name: "Budi Rahasia" });
  await page.goto("/tv");
  await expect(page.getByText("Menunggu panggilan berikutnya")).toBeVisible();
  await expect(page.getByText("Langsung")).toBeVisible();
  await call("rian", ids.rian);
  const called = page.getByRole("region", { name: "Dipanggil" });
  await expect(called.getByText("1 dipanggil", { exact: true })).toBeAttached();
  await expect(called.getByText("Kursi 1 · Rian")).toBeVisible();
  expect(await page.content()).not.toContain("Budi Rahasia");
});

test("panggilan terbaru menggantikan yang lama", async ({ page }) => {
  await taken();
  await taken();
  await call("rian", ids.rian);
  await page.goto("/tv");
  await call("bayu", ids.bayu);
  const called = page.getByRole("region", { name: "Dipanggil" });
  await expect(called.getByText("2 dipanggil", { exact: true })).toBeAttached();
});

test("QR menuju halaman ambil nomor", async ({ page }) => {
  await page.goto("/tv");
  const qr = page.getByRole("img", { name: "QR untuk mengambil nomor" });
  expect((await qr.boundingBox())!.width).toBeGreaterThanOrEqual(200);
});

for (const [width, height] of [
  [1920, 1080],
  [1280, 720],
]) {
  test(`penuh sekalipun tidak perlu digulir di ${width}x${height}`, async ({ page }) => {
    const extra = [4, 5, 6].map((chair_no) => ({ name: `Kapster ${chair_no}`, chair_no, status: "available" }));
    must(await admin.from("barbers").insert(extra).select("id"));
    try {
      for (let i = 0; i < 30; i++) await taken();
      must(await admin.from("tickets").update({ number: 128 }).eq("number", 1).select());
      await call("rian", ids.rian);
      await page.setViewportSize({ width, height });
      await page.goto("/tv");
      await expect(page.getByText("Kapster 6")).toBeInViewport({ ratio: 1 });
      await expect(page.getByRole("img", { name: "QR untuk mengambil nomor" })).toBeInViewport({ ratio: 1 });
      const overflow = await page.evaluate(() => {
        const d = document.documentElement;
        const clipped = [...document.querySelectorAll("main *")].filter((el) => {
          const box = el.getBoundingClientRect();
          return box.width > 1 && (box.right > innerWidth + 1 || box.bottom > innerHeight + 1);
        });
        return { x: d.scrollWidth - d.clientWidth, y: d.scrollHeight - d.clientHeight, clipped: clipped.length };
      });
      expect(overflow).toEqual({ x: 0, y: 0, clipped: 0 });
    } finally {
      await resetDb();
    }
  });
}

test("saat semua kapster istirahat, yang menunggu tetap tampil", async ({ page }) => {
  await taken();
  await taken();
  must(await admin.from("barbers").update({ status: "break" }).gte("chair_no", 1).select());
  await page.goto("/tv");
  await expect(page.getByText("Belum ada antrean")).toHaveCount(0);
  await expect(page.getByRole("list", { name: "Berikutnya" }).getByRole("listitem")).toHaveText(["1", "2"]);
});

test("jam terus berjalan walau data berhenti datang", async ({ page }) => {
  await page.clock.install();
  await page.goto("/tv");
  await expect(page.getByText("Langsung")).toBeVisible();
  const clock = page.getByTestId("jam");
  const before = await clock.textContent();
  await page.route("**/api/queue", (route) => route.abort());
  await page.clock.fastForward(3 * 60_000);
  await expect(clock).not.toHaveText(before!);
});

test("status terbaca dari jauh", async ({ page }) => {
  await taken();
  await call("rian", ids.rian);
  await page.goto("/tv");
  const seats = page.getByRole("list", { name: "Semua kursi" });
  for (const text of [seats.getByText("Dipanggil"), page.getByText(/^(Langsung|Menyambung)$/)]) {
    expect(await text.evaluate((el) => parseFloat(getComputedStyle(el).fontSize))).toBeGreaterThanOrEqual(24);
  }
});

test("saat tutup, TV memberi tahu jam buka dan tidak mengajak scan", async ({ page }) => {
  await resetDb({ is_open: false, open_time: "10:00" });
  await page.goto("/tv");
  await expect(page.getByText("Tutup. Buka lagi pukul 10.00.")).toBeVisible();
  await expect(page.getByText("Scan untuk ambil nomor")).toHaveCount(0);
  await expect(page.getByRole("img", { name: "QR untuk mengambil nomor" })).toHaveCount(0);
});

test("tutup tetapi masih ada yang menunggu: panggilan tetap berjalan", async ({ page }) => {
  await taken();
  must(await admin.from("shop_settings").update({ is_open: false }).eq("id", 1).select());
  await page.goto("/tv");
  await expect(page.getByText("Menunggu panggilan berikutnya")).toBeVisible();
  await expect(page.getByRole("list", { name: "Berikutnya" })).toContainText("1");
  await expect(page.getByText("Scan untuk ambil nomor")).toHaveCount(0);
});

test("nomor berikutnya tampil berurutan", async ({ page }) => {
  must(await admin.from("barbers").update({ status: "off" }).eq("id", ids.dimas).select());
  await taken();
  await call("rian", ids.rian);
  await taken({ barber: ids.rian });
  await taken({ barber: ids.bayu });
  await page.goto("/tv");
  await expect(page.getByRole("list", { name: "Berikutnya" }).getByRole("listitem")).toHaveText(["2", "3"]);
});

test("tombol suara terbaca dari jauh dan hilang setelah menyala", async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.goto("/tv");
  const sound = page.getByRole("button", { name: "Nyalakan suara" });
  expect(await sound.evaluate((el) => parseFloat(getComputedStyle(el).fontSize))).toBeGreaterThanOrEqual(26);
  await sound.click();
  await expect(sound).toHaveCount(0);
});
