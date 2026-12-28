import { expect, test } from "vitest";
import { pollInterval } from "@/lib/queue/poll";

const shop = { open: "10:00:00", close: "21:00:00", active: false };

test.each([
  ["buka", "12:00:00", 5_000],
  ["tepat jam buka", "10:00:00", 5_000],
  ["tepat jam tutup", "21:00:00", 600_000],
  ["tengah malam", "02:00:00", 600_000],
  ["3 menit sebelum buka", "09:57:00", 180_000],
  ["sedetik sebelum buka", "09:59:59", 5_000],
])("%s", (_name, time, expected) => {
  expect(pollInterval({ ...shop, time })).toBe(expected);
});

test("nomor yang masih aktif setelah tutup tetap diperbarui cepat", () => {
  expect(pollInterval({ ...shop, time: "21:10:00", active: true })).toBe(5_000);
});

test("isi demo yang basi melambat walau toko buka dan ada nomor aktif", () => {
  expect(pollInterval({ ...shop, time: "12:00:00", active: true, stale: true })).toBe(600_000);
});
