import { expect, test } from "vitest";
import { ServerEnv } from "@/lib/env.schema";
import { assertDemo } from "../../scripts/local-env";

const url = (host: string) => `postgres://a:b@${host}/neondb?sslmode=require`;

test("alamat demo yang sama dengan database utama ditolak, juga lewat pooler", () => {
  const main = url("ep-satu-123-pooler.ap-southeast-1.aws.neon.tech");
  for (const host of ["ep-satu-123-pooler", "ep-satu-123"]) {
    expect(() => assertDemo(url(`${host}.ap-southeast-1.aws.neon.tech`), main)).toThrow("database utama");
  }
});

test("alamat lain diterima, alamat kosong tidak", () => {
  const demo = url("ep-dua-456.ap-southeast-1.aws.neon.tech");
  expect(assertDemo(demo, url("ep-satu-123.ap-southeast-1.aws.neon.tech"))).toBe(demo);
  expect(assertDemo(demo, undefined)).toBe(demo);
  expect(() => assertDemo(undefined, undefined)).toThrow(".env.demo.local");
});

const base = { DATABASE_URL: "postgres://a:b@localhost/x", BETTER_AUTH_SECRET: "r".repeat(32) };

test("mode demo hanya aktif dengan nilai 1, dan butuh kata sandi akun contoh", () => {
  expect(ServerEnv.parse({ ...base, DEMO_MODE: "" }).DEMO_MODE).toBe(false);
  expect(ServerEnv.parse(base).DEMO_MODE).toBe(false);
  expect(ServerEnv.parse({ ...base, DEMO_MODE: "1", DEMO_STAFF_PASSWORD: "x".repeat(12) }).DEMO_MODE).toBe(true);
  expect(ServerEnv.safeParse({ ...base, DEMO_MODE: "1" }).success).toBe(false);
  expect(ServerEnv.safeParse({ ...base, DEMO_MODE: "true" }).success).toBe(false);
});
