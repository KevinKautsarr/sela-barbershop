import { expect, test } from "vitest";
import { normalizePhone } from "@/lib/phone";

test.each([
  ["0812-3456-7890", "6281234567890"],
  ["+62 812 3456 7890", "6281234567890"],
  ["6281234567890", "6281234567890"],
  ["(0812) 3456.7890", "6281234567890"],
])("%s dinormalkan", (input, expected) => {
  expect(normalizePhone(input)).toBe(expected);
});

test.each(["12345", "021 555 1234", "0812", "08123456789012345", "0812abc34567", ""])(
  "%s ditolak",
  (input) => {
    expect(normalizePhone(input)).toBeNull();
  },
);
