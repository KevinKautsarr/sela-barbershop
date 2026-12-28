import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { Client } from "pg";
import { verifiedSsl } from "../src/lib/db/core";
import { assertLocal, loadDemoEnv, loadLocalEnv, loadNeonEnv } from "./local-env";

/** Menerapkan file yang belum pernah diterapkan, satu transaksi per file. */
export async function migrate(client: Client, folder = "db/migrations"): Promise<string[]> {
  await client.query(
    "create table if not exists public.schema_migrations (name text primary key, applied_at timestamptz not null default now())",
  );
  const { rows } = await client.query<{ name: string }>("select name from public.schema_migrations");
  const done = new Set(rows.map((r) => r.name));
  const pending = readdirSync(folder)
    .filter((name) => name.endsWith(".sql") && !done.has(name))
    .sort();
  for (const name of pending) {
    try {
      await client.query("begin");
      await client.query(readFileSync(join(folder, name), "utf8"));
      await client.query("insert into public.schema_migrations (name) values ($1)", [name]);
      await client.query("commit");
    } catch (error) {
      await client.query("rollback");
      throw new Error(`${name} gagal: ${error instanceof Error ? error.message : error}`, { cause: error });
    }
  }
  return pending;
}

async function main() {
  const neon = process.argv.includes("--neon");
  const demo = process.argv.includes("--demo");
  const reset = process.argv.includes("--reset");
  if (demo) loadDemoEnv();
  else if (neon) loadNeonEnv();
  else loadLocalEnv();
  // Migrasi butuh koneksi langsung; alamat pooled Neon berbagi sesi dengan klien lain.
  const url = neon || demo ? process.env.DATABASE_URL_UNPOOLED : assertLocal(process.env.DATABASE_URL);
  if (!url) throw new Error("DATABASE_URL_UNPOOLED belum ada. Jalankan neon env pull.");
  if (reset) assertLocal(url);

  const client = new Client({ connectionString: verifiedSsl(url) });
  await client.connect();
  try {
    if (reset) await client.query("drop schema public cascade; create schema public");
    const applied = await migrate(client);
    console.log(applied.length ? `Diterapkan: ${applied.join(", ")}` : "Database sudah terbaru.");
    const { rows } = await client.query("select 1 from public.shop_settings");
    if (rows.length === 0) {
      await client.query(readFileSync("db/seed.sql", "utf8"));
      console.log("Data contoh diisi.");
    }
  } finally {
    await client.end();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
