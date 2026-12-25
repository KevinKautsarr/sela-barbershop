import { expect, test } from "vitest";
import { formatClock, formatIdr, formatTurnTime, formatWait, parseIdr } from "@/lib/format";

test("rupiah memakai titik ribuan tanpa spasi dan desimal", () => {
  expect(formatIdr(45000)).toBe("Rp45.000");
  expect(formatIdr(1250000)).toBe("Rp1.250.000");
  expect(formatIdr(0)).toBe("Rp0");
});

test("jam selalu dalam waktu Jakarta", () => {
  expect(formatClock("2026-12-24T07:32:00Z")).toBe("14.32");
  expect(formatClock("2026-12-24T17:05:00Z")).toBe("00.05");
});

test.each([
  [null, "Estimasi belum tersedia"],
  [{ low: 0, high: 5 }, "Kurang dari 5 menit"],
  [{ low: 20, high: 40 }, "20–40 menit"],
])("rentang tunggu %j", (range, text) => {
  expect(formatWait(range)).toBe(text);
});

test.each([
  ["45000", 45000],
  ["45.000", 45000],
  ["Rp 1.250.000", 1250000],
  ["0", 0],
  ["-1", null],
  ["45.00", null],
  ["45,5", null],
  ["", null],
  ["99999999999999999999", null],
])("parseIdr %s", (text, expected) => {
  expect(parseIdr(text)).toBe(expected);
});

test.each([
  // Dibulatkan ke 5 menit keluar rentang, supaya tidak terkesan lebih pasti dari kenyataannya.
  [{ low: 30, high: 50 }, "sekitar pukul 13.10–13.35"],
  [{ low: 0, high: 15 }, "sebelum pukul 13.00"],
])("jam giliran dari pukul 12.44 untuk %o", (wait, expected) => {
  expect(formatTurnTime("2026-12-25T05:44:00.000Z", wait)).toBe(expected);
});

test("jam giliran melewati tengah malam", () => {
  expect(formatTurnTime("2026-12-25T16:50:00.000Z", { low: 5, high: 20 })).toBe("sekitar pukul 23.55–00.10");
});
