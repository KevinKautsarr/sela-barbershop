import type { Page } from "@playwright/test";

export * from "../db/helpers";

export async function takeNumber(page: Page, name = "Budi") {
  await page.goto("/antre");
  await page.getByLabel("Nama panggilan").fill(name);
  await page.getByRole("button", { name: "Ambil nomor" }).click();
  await page.waitForURL(/\/t\/[0-9a-f-]{36}$/);
}

export async function noHorizontalScroll(page: Page) {
  return page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);
}
