import { expect, test } from "vitest";
import { ServerEnv } from "@/lib/env.schema";

const base = { DATABASE_URL: "postgres://a:b@localhost/x", BETTER_AUTH_SECRET: "r".repeat(32) };

test("mode demo hanya aktif dengan nilai 1", () => {
  expect(ServerEnv.parse(base).DEMO_MODE).toBe(false);
  expect(ServerEnv.parse({ ...base, DEMO_MODE: "" }).DEMO_MODE).toBe(false);
  expect(ServerEnv.parse({ ...base, DEMO_MODE: "1" }).DEMO_MODE).toBe(true);
  expect(ServerEnv.safeParse({ ...base, DEMO_MODE: "true" }).success).toBe(false);
});
