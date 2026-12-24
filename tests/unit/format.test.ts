import { expect, test } from "vitest";
import { formatClock, formatIdr } from "@/lib/format";

test("rupiah memakai titik ribuan tanpa spasi dan desimal", () => {
  expect(formatIdr(45000)).toBe("Rp45.000");
  expect(formatIdr(1250000)).toBe("Rp1.250.000");
  expect(formatIdr(0)).toBe("Rp0");
});

test("jam selalu dalam waktu Jakarta", () => {
  expect(formatClock("2026-12-24T07:32:00Z")).toBe("14.32");
  expect(formatClock("2026-12-24T17:05:00Z")).toBe("00.05");
});
