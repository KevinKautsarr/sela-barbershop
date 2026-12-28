import { execFileSync } from "node:child_process";
import { createDb } from "../src/lib/db/core";
import { fillDay } from "../src/lib/demo/fill";
import { DEMO_HOURS } from "../src/lib/demo/refresh";
import { assertLocal, loadLocalEnv, loadNeonEnv } from "./local-env";

// Menjadikan database ini demo: tabel, akun contoh, isi, dan penanda bahwa ia boleh dikosongkan dan diisi ulang.
const neon = process.argv.includes("--neon");
if (neon) loadNeonEnv();
else loadLocalEnv();
const url = neon ? process.env.DATABASE_URL! : assertLocal(process.env.DATABASE_URL);

const run = (script: string) =>
  execFileSync(process.execPath, ["--import", "tsx", `scripts/${script}`, ...(neon ? ["--neon"] : [])], { stdio: "inherit" });
run("migrate.ts");
run("seed-staff.ts");

const { pool, transaction } = createDb(url);
try {
  await transaction(async (q) => {
    const [{ foreign }] = await q<{ foreign: boolean }>(
      "select exists (select 1 from public.tickets) and not exists (select 1 from public.demo_state) as foreign",
    );
    if (neon && foreign) throw new Error("Database ini sudah berisi nomor dan bukan database demo. Tidak ada yang diubah.");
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
