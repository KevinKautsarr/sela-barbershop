import { createDb } from "../src/lib/db/core";
import { assertLocal, loadLocalEnv } from "./local-env";

// Mengisi antrean lokal seperti siang hari yang ramai. Menghapus nomor yang ada.
loadLocalEnv();
const { pool, query } = createDb(assertLocal(process.env.DATABASE_URL));

await query("delete from public.sale_items");
await query("delete from public.sales");
await query("delete from public.tickets");
await query("delete from public.daily_counters");
await query("update public.shop_settings set is_open = true, open_time = '10:00', close_time = '21:00' where id = 1");
await query("update public.barbers set status = 'available' where is_active");

const [{ today }] = await query<{ today: string }>("select public.shop_today() as today");
const services = await query<{ id: string; name: string; duration_min: number; price_idr: number }>(
  "select id, name, duration_min, price_idr from public.services where is_active order by sort",
);
const barbers = await query<{ id: string }>("select id from public.barbers where is_active order by chair_no");
if (services.length < 4 || barbers.length < 3) throw new Error("Data contoh tidak lengkap. Jalankan npm run db:reset.");

const now = Date.now();
const ago = (minutes: number) => new Date(now - minutes * 60_000).toISOString();

type Line = { name: string; service: number; status: string; barber?: number; wants?: number; since: number; note?: string };
const lines: Line[] = [
  { name: "Arif", service: 0, status: "serving", barber: 0, since: 48 },
  { name: "Joko", service: 3, status: "serving", barber: 1, since: 44 },
  { name: "Tono", service: 2, status: "skipped", since: 40 },
  { name: "Bagas", service: 1, status: "called", barber: 2, since: 36, note: "Samping tipis, atas jangan terlalu pendek" },
  { name: "Yusuf", service: 0, status: "waiting", since: 30 },
  { name: "Hendra", service: 0, status: "waiting", wants: 0, since: 25 },
  { name: "Galih", service: 2, status: "waiting", since: 19 },
  { name: "Fajar", service: 3, status: "waiting", since: 14 },
  { name: "Rizky", service: 1, status: "waiting", wants: 1, since: 8 },
  { name: "Andi", service: 0, status: "waiting", since: 3 },
];

await query("insert into public.daily_counters (service_date, last_number) values ($1, $2)", [today, lines.length]);
const rows = lines.map((line, i) => {
        const service = services[line.service];
        const held = line.barber !== undefined;
        return {
          service_date: today,
          number: i + 1,
          customer_name: line.name,
          note: line.note ?? null,
          service_id: service.id,
          service_name: service.name,
          duration_min: service.duration_min,
          price_idr: service.price_idr,
          preferred_barber_id: line.wants === undefined ? null : barbers[line.wants].id,
          barber_id: held ? barbers[line.barber!].id : null,
          status: line.status,
          source: "qr",
          created_at: ago(line.since),
          queued_at: ago(line.since),
          called_at: line.status === "waiting" ? null : ago(line.status === "called" ? 1 : 16),
          started_at: line.status === "serving" ? ago(14) : null,
        };
      });
const columns = Object.keys(rows[0]).join(", ");
const tickets = await query<{ number: number; status: string; customer_name: string; token: string }>(
  `insert into public.tickets (${columns})
   select ${columns} from jsonb_populate_recordset(null::public.tickets, $1::jsonb)
   returning number, status, customer_name, token`,
  [JSON.stringify(rows)],
);
await pool.end();

const site = process.env.NEXT_PUBLIC_SITE_URL;
for (const t of tickets) console.log(`${String(t.number).padStart(3)}  ${t.status.padEnd(8)} ${t.customer_name.padEnd(7)} ${site}/t/${t.token}`);
