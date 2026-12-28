import { expect, test } from "vitest";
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
