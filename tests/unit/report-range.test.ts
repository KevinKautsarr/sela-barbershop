import { expect, test } from "vitest";
import { niceMax, parseRange, rangeDates } from "@/lib/sales/range";

test.each([
  ["hari-ini", "2026-12-24", { from: "2026-12-24", to: "2026-12-24" }],
  ["7-hari", "2026-12-24", { from: "2026-12-18", to: "2026-12-24" }],
  ["7-hari", "2027-01-03", { from: "2026-12-28", to: "2027-01-03" }],
  ["bulan-ini", "2026-12-24", { from: "2026-12-01", to: "2026-12-24" }],
] as const)("%s pada %s", (range, today, expected) => {
  expect(rangeDates(range, today)).toEqual(expected);
});

test("rentang dari URL yang tidak dikenal menjadi hari ini", () => {
  expect(parseRange("7-hari")).toBe("7-hari");
  for (const wrong of ["toString", "", undefined, ["7-hari", "x"]]) expect(parseRange(wrong)).toBe("hari-ini");
});

test.each([
  [215000, 250000],
  [250000, 250000],
  [45000, 50000],
  [1_010_000, 2_000_000],
  [0, 1],
])("puncak sumbu untuk %i", (value, expected) => {
  expect(niceMax(value)).toBe(expected);
});
