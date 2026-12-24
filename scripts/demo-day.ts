import { createClient } from "@supabase/supabase-js";
import { assertLocal, loadLocalEnv } from "./local-env";

// Mengisi antrean lokal seperti siang hari yang ramai. Menghapus nomor yang ada.
loadLocalEnv();
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
assertLocal(url);
const db = createClient(url!, process.env.SUPABASE_SECRET_KEY!, {
  auth: { persistSession: false, autoRefreshToken: false },
});

function must<T>({ data, error }: { data: T; error: { message: string } | null }): NonNullable<T> {
  if (error) throw new Error(error.message);
  return data as NonNullable<T>;
}

must(await db.from("tickets").delete().gte("number", 0).select("id"));
must(await db.from("daily_counters").delete().gte("last_number", 0).select());
must(await db.from("shop_settings").update({ is_open: true, open_time: "10:00", close_time: "21:00" }).eq("id", 1).select());
must(await db.from("barbers").update({ status: "available" }).eq("is_active", true).select());

const today: string = must(await db.rpc("shop_today"));
const services = must(await db.from("services").select("id, name, duration_min, price_idr").eq("is_active", true).order("sort"));
const barbers = must(await db.from("barbers").select("id, name").eq("is_active", true).order("chair_no"));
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

must(await db.from("daily_counters").insert({ service_date: today, last_number: lines.length }).select());
const tickets = must(
  await db
    .from("tickets")
    .insert(
      lines.map((line, i) => {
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
      }),
    )
    .select("number, status, customer_name, token"),
);

const site = process.env.NEXT_PUBLIC_SITE_URL;
for (const t of tickets) console.log(`${String(t.number).padStart(3)}  ${t.status.padEnd(8)} ${t.customer_name.padEnd(7)} ${site}/t/${t.token}`);
