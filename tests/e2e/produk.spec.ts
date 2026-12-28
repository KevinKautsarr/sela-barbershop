import { expect, test, type Page } from "@playwright/test";
import { admin, ids, must, resetDb, signInAs, staffPage } from "./helpers";

test.beforeEach(() => resetDb());

test.describe("produk", () => {
  let owner: Page;
  test.beforeEach(async ({ browser }) => {
    owner = await staffPage(browser, "owner");
    await owner.goto("/kelola/produk");
  });
  test.afterEach(() => owner.context().close());
  const form = (name: string) => owner.getByRole("form", { name, exact: true });
  const product = async (id: string) => must(await admin.from("products").select("price_idr, stock").eq("id", id).single());

  test("menyimpan harga tidak menimpa stok yang baru terjual", async () => {
    await expect(async () => {
      const toggle = owner.getByRole("button", { name: "Ubah Pomade", exact: true });
      if (await toggle.isVisible()) await toggle.click();
      await expect(form("Pomade").getByLabel("Harga")).toBeVisible({ timeout: 500 });
    }).toPass();
    await form("Pomade").getByLabel("Harga").fill("90.000");
    must(
      await (await signInAs("kasir")).rpc("checkout", {
        p_ticket_id: null, p_products: JSON.stringify([{ product_id: ids.pomade, qty: 3 }]), p_method: "qris",
        p_cash_received: null, p_idempotency_key: crypto.randomUUID(),
      }),
    );
    await form("Pomade").getByRole("button", { name: "Simpan" }).click();
    await expect(form("Pomade").getByText("Tersimpan")).toBeVisible();
    expect(await product(ids.pomade)).toEqual({ price_idr: 90000, stock: 7 });
  });

  test("stok ditambah dan dikurangi, tidak pernah minus", async () => {
    const stock = form("Stok Pomade");
    await expect(stock).toContainText("Stok 10");
    await stock.getByLabel("Jumlah").fill("5");
    await stock.getByRole("button", { name: "Tambah" }).click();
    await expect(stock).toContainText("Stok 15");
    await stock.getByLabel("Jumlah").fill("16");
    await stock.getByRole("button", { name: "Kurangi" }).click();
    await expect(stock.getByRole("alert")).toHaveText("Stok hanya 15.");
    await stock.getByLabel("Jumlah").fill("1,5");
    await stock.getByRole("button", { name: "Tambah" }).click();
    await expect(stock.getByRole("alert")).toHaveText("Isi jumlah antara 1 dan 1.000.");
    expect((await product(ids.pomade)).stock).toBe(15);
  });

  test("menambah produk, angka yang tidak masuk akal ditolak", async () => {
    const baru = form("Produk baru");
    await baru.getByLabel("Nama").fill("Sisir");
    await baru.getByLabel("Harga").fill("-1");
    await baru.getByLabel("Stok").fill("2,5");
    await baru.getByRole("button", { name: "Tambah" }).click();
    await expect(baru.getByText("Isi harga antara Rp0 dan Rp10.000.000.")).toBeVisible();
    await expect(baru.getByText("Isi stok antara 0 dan 1.000.")).toBeVisible();
    await baru.getByLabel("Harga").fill("20.000");
    await baru.getByLabel("Stok").fill("4");
    await baru.getByRole("button", { name: "Tambah" }).click();
    await expect(form("Stok Sisir")).toContainText("Stok 4");
  });
});
