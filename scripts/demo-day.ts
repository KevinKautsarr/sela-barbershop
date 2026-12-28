import { createDb } from "../src/lib/db/core";
import { fillDay } from "../src/lib/demo/fill";
import { assertLocal, loadLocalEnv } from "./local-env";

// Mengisi antrean lokal seperti siang hari yang ramai. Menghapus nomor yang ada.
loadLocalEnv();
const { pool, transaction } = createDb(assertLocal(process.env.DATABASE_URL));
const tickets = await transaction((q) => fillDay(q, { open: "10:00", close: "21:00" }));
await pool.end();

const site = process.env.NEXT_PUBLIC_SITE_URL;
for (const t of tickets) console.log(`${String(t.number).padStart(3)}  ${t.status.padEnd(8)} ${t.customer_name.padEnd(7)} ${site}/t/${t.token}`);
