import { expect, test } from "vitest";
import { connectionState } from "@/lib/live/connection";

test.each([
  [true, 89_000, "live"],
  [true, 91_000, "offline"],
  [false, 29_000, "polling"],
  [false, 31_000, "offline"],
])("tersambung=%s, data berumur %i ms: %s", (joined, age, expected) => {
  expect(connectionState({ joined, lastOkAt: 1000, now: 1000 + age })).toBe(expected);
});
