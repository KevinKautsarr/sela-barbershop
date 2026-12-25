import { expect, test } from "vitest";
import { connectionState } from "@/lib/live/connection";

test.each([
  [5_000, 20_000, "live"],
  [5_000, 20_001, "offline"],
  [600_000, 610_000, "live"],
  [600_000, 616_000, "offline"],
])("jeda %i ms, umur data %i ms: %s", (pollMs, age, expected) => {
  expect(connectionState({ lastOkAt: 1000, now: 1000 + age, pollMs })).toBe(expected);
});
