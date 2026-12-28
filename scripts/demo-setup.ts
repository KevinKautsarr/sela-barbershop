import { execFileSync } from "node:child_process";
import { createDb } from "../src/lib/db/core";
import { fillDay } from "../src/lib/demo/fill";
import { DEMO_HOURS } from "../src/lib/demo/refresh";
import { assertLocal, loadDemoEnv, loadLocalEnv } from "./local-env";

// Menyiapkan database untuk situs demo: tabel, akun contoh, isi, dan penanda bahwa ia boleh diisi ulang.
const demo = process.argv.includes("--demo");
if (demo) loadDemoEnv();
else loadLocalEnv();
const url = demo ? process.env.DATABASE_URL! : assertLocal(process.env.DATABASE_URL);

const run = (script: string) =>
  execFileSync(process.execPath, ["--import", "tsx", `scripts/${script}`, ...(demo ? ["--demo"] : [])], { stdio: "inherit" });
run("migrate.ts");
run("seed-staff.ts");

const { pool, transaction } = createDb(url);
try {
  await transaction(async (q) => {
    const [{ foreign }] = await q<{ foreign: boolean }>(
      "select exists (select 1 from public.tickets) and not exists (select 1 from public.demo_state) as foreign",
    );
    if (demo && foreign) throw new Error("Database ini sudah berisi nomor dan bukan database demo. Tidak ada yang diubah.");
    await fillDay(q, DEMO_HOURS);
    await q(
      `insert into public.demo_state (id, filled_at, service_date) values (1, now(), public.shop_today())
       on conflict (id) do update set filled_at = excluded.filled_at, service_date = excluded.service_date`,
    );
  });
  console.log("Data demo diisi.");
} finally {
  await pool.end();
}
