import { afterEach, beforeEach, expect, test } from "vitest";
import { admin, must, resetDb } from "./helpers";

beforeEach(() => resetDb());
afterEach(() => resetDb());

test("satu kursi hanya untuk satu kapster aktif", async () => {
  const { error } = await admin.from("barbers").insert({ name: "Eko", chair_no: 2 });
  expect(error?.code).toBe("23505");
});

test("kursi kapster nonaktif boleh dipakai lagi", async () => {
  must(await admin.from("barbers").insert({ name: "Eko", chair_no: 2, is_active: false }).select());
});
