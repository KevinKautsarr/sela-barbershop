import { expect, test, type Page } from "@playwright/test";
import { admin, ids, must, resetDb, staffPage, taken } from "./helpers";

test.beforeEach(() => resetDb());

async function done() {
  const ticket = await taken({ name: "Budi Rahasia" });
  must(await admin.from("tickets").update({ status: "done", barber_id: ids.rian, finished_at: new Date().toISOString() }).eq("id", ticket.id));
  return ticket;
}
const comments = (page: Page) => page.getByRole("region", { name: "Kata pelanggan" });

test("memberi ulasan dengan keyboard, lalu tampil di landing sebagai teks biasa", async ({ page }) => {
  const { token } = await done();
  await page.goto(`/t/${token}`);
  await page.getByRole("button", { name: "Kirim ulasan" }).click();
  await expect(page.getByText("Pilih 1 sampai 5 bintang dulu.")).toBeVisible();
  await expect(page.getByRole("radio", { name: "1 dari 5" })).toBeFocused();
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("radio", { name: "4 dari 5" })).toBeChecked();
  await page.getByLabel("Komentar").fill("<img src=x onerror=alert(1)>");
  await page.getByRole("button", { name: "Kirim ulasan" }).click();
  await expect(page.getByText("Terima kasih, ulasanmu tersimpan.")).toBeVisible();
  await page.reload();
  await expect(page.getByText("Terima kasih, ulasanmu tersimpan.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Kirim ulasan" })).toHaveCount(0);

  await page.goto("/");
  await expect(comments(page)).toContainText("<img src=x onerror=alert(1)>");
  await expect(comments(page)).toContainText("4 dari 5 untuk Rian");
  await expect(page.getByRole("region", { name: "Kapster" }).getByRole("listitem").filter({ hasText: "Rian" })).toContainText("4,0 dari 1 ulasan");
  await expect(page.locator("body")).not.toContainText("Budi Rahasia");

  // Kapster dengan dan tanpa bintang tetap sejajar di layar lebar.
  await page.setViewportSize({ width: 1280, height: 800 });
  const tops = await Promise.all(["Rian", "Bayu", "Dimas"].map(async (name) => (await page.getByRole("heading", { name, exact: true }).boundingBox())!.y));
  expect(new Set(tops.map(Math.round)).size).toBe(1);
});

test("tanpa ulasan, landing tidak menampilkan bagian kosong", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Kapster" })).toBeVisible();
  await expect(page.getByText("ulasan")).toHaveCount(0);
  await expect(comments(page)).toHaveCount(0);
});

test("jawaban yang hilang tidak membuat ulasan kedua", async ({ page }) => {
  const { token } = await done();
  await page.goto(`/t/${token}`);
  let lost = true;
  await page.route("**/t/**", async (route) => {
    if (route.request().method() !== "POST" || !lost) return route.fallback();
    lost = false;
    await route.fetch();
    await route.abort();
  });
  await page.getByText("5 dari 5").check({ force: true });
  await page.getByRole("button", { name: "Kirim ulasan" }).click();
  await expect(page.getByText("Belum berhasil. Coba lagi.")).toBeVisible();
  await page.getByRole("button", { name: "Kirim ulasan" }).click();
  await expect(page.getByText("Terima kasih, ulasanmu tersimpan.")).toBeVisible();
  expect(must(await admin.from("reviews").select("rating"))).toEqual([{ rating: 5 }]);
});

test("pemilik menyembunyikan komentar, ratingnya tetap", async ({ browser, page }) => {
  const { token } = await done();
  must(await admin.rpc("submit_review", { p_token: token, p_rating: 2, p_comment: "Kurang rapi" }));
  const owner = await staffPage(browser, "owner");
  await owner.goto("/kelola/ulasan");
  await owner.getByRole("button", { name: /^Sembunyikan/ }).click();
  await expect(owner.getByRole("button", { name: /^Tampilkan/ })).toBeVisible();
  await page.goto("/");
  await expect(page.getByText("2,0 dari 1 ulasan")).toBeVisible();
  await expect(page.getByText("Kurang rapi")).toHaveCount(0);
  await owner.getByRole("button", { name: /^Tampilkan/ }).click();
  await expect(owner.getByRole("button", { name: /^Sembunyikan/ })).toBeVisible();
  await page.reload();
  await expect(comments(page)).toContainText("Kurang rapi");
  await owner.context().close();
});
