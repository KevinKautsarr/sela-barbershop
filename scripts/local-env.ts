import { randomBytes } from "node:crypto";
import { existsSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

// next dev membaca file ini lebih dulu daripada .env.local, yang berisi alamat Neon.
const LOCAL = ".env.development.local";
const NEON = ".env.local";

export function loadLocalEnv() {
  if (existsSync(LOCAL)) process.loadEnvFile(LOCAL);
}

/** Hanya untuk perintah yang memang ditujukan ke Neon. */
export function loadNeonEnv() {
  if (existsSync(NEON)) process.loadEnvFile(NEON);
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
      "DATABASE_URL=postgres://sela:sela-lokal@127.0.0.1:54329/sela",
      `BETTER_AUTH_SECRET=${randomBytes(32).toString("base64url")}`,
      "NEXT_PUBLIC_SITE_URL=http://localhost:3000",
      `SEED_STAFF_PASSWORD=${randomBytes(18).toString("base64url")}`,
      "",
    ].join("\n"),
  );
  console.log(`${LOCAL} dibuat.`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) write();
