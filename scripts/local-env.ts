import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const FILE = ".env.local";

export function loadLocalEnv() {
  if (existsSync(FILE)) process.loadEnvFile(FILE);
}

export function assertLocal(url: string | undefined) {
  const host = url ? new URL(url).hostname : "";
  if (host !== "127.0.0.1" && host !== "localhost") {
    throw new Error(`Hanya boleh dijalankan pada Supabase lokal, bukan "${host}".`);
  }
}

/** Menulis .env.local dari Supabase lokal yang sedang berjalan. */
function write() {
  if (existsSync(FILE)) {
    console.log(`${FILE} sudah ada, tidak diubah.`);
    return;
  }
  const out = execFileSync(process.execPath, ["node_modules/supabase/dist/supabase.js", "status", "-o", "env"], {
    encoding: "utf8",
  });
  const get = (key: string) => {
    const value = out.match(new RegExp(`^${key}="?([^"\\r\\n]+)`, "m"))?.[1];
    if (!value) throw new Error(`${key} tidak ada di "supabase status". Sudah menjalankan npx supabase start?`);
    return value;
  };
  writeFileSync(
    FILE,
    [
      `NEXT_PUBLIC_SUPABASE_URL=${get("API_URL")}`,
      `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=${get("PUBLISHABLE_KEY")}`,
      `SUPABASE_SECRET_KEY=${get("SECRET_KEY")}`,
      "NEXT_PUBLIC_SITE_URL=http://localhost:3000",
      `SEED_STAFF_PASSWORD=${randomBytes(18).toString("base64url")}`,
      "",
    ].join("\n"),
  );
  console.log(`${FILE} dibuat.`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) write();
