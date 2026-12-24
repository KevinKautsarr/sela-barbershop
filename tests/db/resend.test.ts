import { beforeEach, expect, test } from "vitest";
import { admin, must, resetDb, take, taken } from "./helpers";

beforeEach(() => resetDb());

test.each([
  ["penuh", { max_waiting: 1 }],
  ["tutup", { is_open: false }],
])("kirim ulang dikenali walau toko sudah %s", async (_name, shop) => {
  const device = crypto.randomUUID();
  await taken({ device });
  must(await admin.from("shop_settings").update(shop).eq("id", 1).select());
  expect((await take({ device })).error).toBe("ALREADY_QUEUED");
});
