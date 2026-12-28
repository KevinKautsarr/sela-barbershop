import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { admin, ids, must, resetDb, signInAs, staffPage, taken } from "./helpers";

test.beforeEach(() => resetDb());

/** Satu nomor yang sudah dibayar, supaya laporan punya isi. */
async function sold() {
  const ticket = await taken({ name: "Dibayar" });
  must(await admin.from("tickets").update({ status: "done", barber_id: ids.rian }).eq("id", ticket.id));
  must(
    await (await signInAs("kasir")).rpc("checkout", {
      p_ticket_id: ticket.id, p_products: JSON.stringify([{ product_id: ids.pomade, qty: 1 }]), p_method: "qris",
      p_cash_received: null, p_idempotency_key: crypto.randomUUID(),
    }),
  );
  must(await admin.rpc("submit_review", { p_token: ticket.token, p_rating: 4, p_comment: "Rapi dan cepat" }));
}

async function check(page: Page) {
  // Warna yang sedang bertransisi bukan keadaan yang dibaca orang.
  await page.waitForTimeout(250);
  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .exclude("nextjs-portal")
    .analyze();
  expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(", ")}`)).toEqual([]);
}
const call = async () => must(await (await signInAs("rian")).rpc("call_next", { p_barber_id: ids.rian }));

test("halaman umum", async ({ page }) => {
  await sold();
  await taken();
  must(await admin.from("barbers").update({ status: "break" }).eq("id", ids.dimas).select());
  for (const path of ["/", "/antre", "/masuk", "/tidak-ada"]) {
    await page.goto(path);
    await check(page);
  }
});

test("form dengan kesalahan", async ({ page }) => {
  await page.goto("/antre");
  await page.getByText("Tambah WhatsApp atau catatan").click();
  await page.getByLabel("Nomor WhatsApp").fill("123");
  await page.getByRole("button", { name: "Ambil nomor" }).click();
  await expect(page.getByText("Nomor WhatsApp belum benar. Contoh: 0812 3456 7890.")).toBeVisible();
  await check(page);
});

test("halaman nomor di setiap status", async ({ page }) => {
  await taken();
  const mine = await taken({ barber: ids.dimas });
  const url = `/t/${mine.token}`;
  await page.goto(url);
  await check(page);
  must(await admin.from("barbers").update({ status: "break" }).eq("id", ids.dimas).select());
  await page.reload();
  await expect(page.getByRole("button", { name: "Pindah ke siapa saja" })).toBeVisible();
  await page.getByRole("button", { name: "Batalkan nomor" }).click();
  await check(page);
  for (const status of ["called", "serving", "done", "skipped", "cancelled"]) {
    must(await admin.from("tickets").update({ status, barber_id: ids.dimas }).eq("id", mine.id).select());
    await page.goto(url);
    await check(page);
  }
});

test("layar TV kosong dan saat memanggil", async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.goto("/tv");
  await check(page);
  await taken();
  await call();
  await expect(page.getByRole("region", { name: "Dipanggil" }).getByText("Kursi 1")).toBeVisible();
  await check(page);
});

test("panel kapster", async ({ browser }) => {
  const page = await staffPage(browser, "kasir");
  const ticket = await taken({ note: "fade", phone: "6281234567890" });
  await taken({ barber: ids.bayu });
  const skipped = await taken();
  must(await admin.from("tickets").update({ status: "skipped" }).eq("id", skipped.id).select());
  await page.goto("/kapster");
  await page.getByRole("button", { name: "Tambah pelanggan" }).click();
  await check(page);
  await call();
  must(await admin.from("tickets").update({ called_at: new Date(Date.now() - 9 * 60_000).toISOString() }).eq("id", ticket.id).select());
  await expect(page.getByText("Sudah dipanggil 9 menit.")).toBeVisible();
  await check(page);
  await page.context().close();
});

test("kasir dengan nomor terpilih dan kesalahan", async ({ browser }) => {
  const ticket = await taken();
  must(await admin.from("tickets").update({ status: "done", barber_id: ids.rian }).eq("id", ticket.id).select());
  const page = await staffPage(browser, "kasir");
  await page.goto("/kasir");
  await check(page);
  await page.getByRole("button", { name: /Budi/ }).click();
  await page.getByRole("button", { name: "Catat pembayaran" }).click();
  await expect(page.getByText("Isi uang yang diterima.")).toBeVisible();
  await check(page);
  await page.context().close();
});

test("pengaturan pemilik", async ({ browser }) => {
  await sold();
  const page = await staffPage(browser, "owner");
  for (const path of ["laporan", "laporan?rentang=7-hari", "layanan", "produk", "kapster", "ulasan", "toko", "qr"]) {
    await page.goto(`/kelola/${path}`);
    await check(page);
  }
  await page.context().close();
});

test("teks diperbesar 200% tidak terpotong ke samping", async ({ page, browser }) => {
  await sold();
  const called = await taken();
  await call();
  const mine = await taken();
  const finished = await taken();
  must(await admin.from("tickets").update({ status: "done", barber_id: ids.rian }).eq("id", finished.id));
  const staff = await staffPage(browser, "owner");
  for (const [view, path] of [
    [page, "/"], [page, "/antre"], [page, "/masuk"], [page, "/tidak-ada"], [page, `/t/${called.token}`], [page, `/t/${mine.token}`],
    [staff, "/kapster"], [staff, "/kelola/layanan"], [staff, "/kelola/toko"], [staff, "/kelola/produk"], [staff, "/kelola/kapster"], [staff, "/kelola/laporan?rentang=7-hari"], [staff, "/kasir"], [staff, "/kelola/ulasan"], [page, `/t/${finished.token}`],
  ] as const) {
    // Lebih sempit dari HP biasa, karena lebar huruf berbeda beberapa piksel antar sistem.
    await view.setViewportSize({ width: 360, height: 800 });
    await view.goto(path);
    await view.addStyleTag({ content: "html{font-size:200%}" });
    expect.soft(await view.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), path).toBeLessThanOrEqual(0);
  }
  await staff.context().close();
});
