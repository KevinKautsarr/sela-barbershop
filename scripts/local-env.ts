import { randomBytes } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { parseEnv } from "node:util";

// next dev membaca file ini lebih dulu daripada .env.local, yang berisi alamat Neon.
const LOCAL = ".env.development.local";
const NEON = ".env.local";
const DEMO = ".env.demo.local";

export function loadLocalEnv() {
  if (existsSync(LOCAL)) process.loadEnvFile(LOCAL);
}

/** Hanya untuk perintah yang memang ditujukan ke Neon. */
export function loadNeonEnv() {
  if (existsSync(NEON)) process.loadEnvFile(NEON);
}

const host = (url: string) => new URL(url).hostname.replace("-pooler.", ".");

/** Situs demo mengosongkan databasenya sendiri, jadi alamatnya tidak boleh sama dengan yang utama. */
export function assertDemo(url: string | undefined, main: string | undefined): string {
  if (!url) throw new Error(`Alamat database belum ada di ${DEMO}.`);
  if (main && host(url) === host(main)) throw new Error(`${DEMO} menunjuk ke database utama. Pakai projek Neon yang terpisah.`);
  return url;
}

/** Hanya untuk perintah dengan --demo. */
export function loadDemoEnv() {
  if (existsSync(DEMO)) process.loadEnvFile(DEMO);
  const main = existsSync(NEON) ? parseEnv(readFileSync(NEON, "utf8")).DATABASE_URL : undefined;
  assertDemo(process.env.DATABASE_URL, main);
  assertDemo(process.env.DATABASE_URL_UNPOOLED, main);
}

export function assertLocal(url: string | undefined): string {
  const host = url ? new URL(url).hostname : "";
  if (!url || (host !== "127.0.0.1" && host !== "localhost")) {
    throw new Error(`Hanya boleh dijalankan pada database lokal, bukan "${host}". Sudah menjalankan npm run setup:env?`);
  }
  return url;
}

function write() {
  if (existsSync(LOCAL)) {
    console.log(`${LOCAL} sudah ada, tidak diubah.`);
    return;
  }
  writeFileSync(
    LOCAL,
    [
      "DATABASE_URL=postgres://sela:sela-lokal@127.0.0.1:15432/sela",
      `BETTER_AUTH_SECRET=${randomBytes(32).toString("base64url")}`,
      "NEXT_PUBLIC_SITE_URL=http://localhost:3000",
      `SEED_STAFF_PASSWORD=${randomBytes(18).toString("base64url")}`,
      "",
    ].join("\n"),
  );
  console.log(`${LOCAL} dibuat.`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) write();
