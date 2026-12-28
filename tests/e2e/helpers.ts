import AxeBuilder from "@axe-core/playwright";
import { expect, type Browser, type Page } from "@playwright/test";
import type { StaffLogin } from "../db/helpers";

export * from "../db/helpers";

export async function takeNumber(page: Page, name = "Budi") {
  await page.goto("/antre");
  await page.getByLabel("Nama panggilan").fill(name);
  await page.getByRole("button", { name: "Ambil nomor" }).click();
  await page.waitForURL(/\/t\/[0-9a-f-]{36}$/);
}

export async function checkAccessible(page: Page) {
  // Warna yang sedang bertransisi bukan keadaan yang dibaca orang.
  await page.waitForTimeout(250);
  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .exclude("nextjs-portal")
    .analyze();
  expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(", ")}`)).toEqual([]);
}

export async function noHorizontalScroll(page: Page) {
  return page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);
}

export async function login(page: Page, who: StaffLogin) {
  await page.goto("/masuk");
  await page.getByLabel("Email").fill(`${who}@sela.test`);
  await page.getByLabel("Kata sandi").fill(process.env.SEED_STAFF_PASSWORD!);
  await page.getByRole("button", { name: "Masuk" }).click();
  await page.waitForURL("**/kapster");
}

const states = new Map<StaffLogin, Awaited<ReturnType<ReturnType<Page["context"]>["storageState"]>>>();

/** Halaman yang sudah login; sesinya dipakai ulang supaya tidak login di tiap tes. */
export async function staffPage(browser: Browser, who: StaffLogin): Promise<Page> {
  const known = states.get(who);
  if (known) return (await browser.newContext({ storageState: known })).newPage();
  const context = await browser.newContext();
  const page = await context.newPage();
  await login(page, who);
  states.set(who, await context.storageState());
  return page;
}
