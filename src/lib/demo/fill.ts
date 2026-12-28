import type { Query } from "@/lib/db/core";

export type FilledTicket = { number: number; status: string; customer_name: string; token: string };

/**
 * Mengosongkan antrean dan penjualan, lalu mengisinya seperti siang hari yang ramai.
 * Pemanggilnya yang wajib memastikan databasenya boleh dikosongkan.
 */
export async function fillDay(query: Query, hours: { open: string; close: string }): Promise<FilledTicket[]> {
  await query("delete from public.reviews");
  await query("delete from public.sale_items");
  await query("delete from public.sales");
  await query("delete from public.tickets");
  await query("delete from public.daily_counters");
  await query("update public.products set stock = 10");
  await query("update public.shop_settings set is_open = true, open_time = $1, close_time = $2 where id = 1", [hours.open, hours.close]);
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
    { name: "Eko", service: 0, status: "done", barber: 0, since: 170 },
    { name: "Surya", service: 1, status: "done", barber: 1, since: 160 },
    { name: "Dodi", service: 3, status: "done", barber: 2, since: 150 },
    { name: "Wahyu", service: 0, status: "done", barber: 0, since: 110 },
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
            called_at: line.status === "waiting" ? null : ago(line.status === "called" ? 1 : line.status === "done" ? line.since - 20 : 16),
            started_at: line.status === "serving" ? ago(14) : line.status === "done" ? ago(line.since - 22) : null,
            finished_at: line.status === "done" ? ago(line.since - 22 - service.duration_min) : null,
          };
        });
  const columns = Object.keys(rows[0]).join(", ");
  const tickets = await query<FilledTicket>(
    `insert into public.tickets (${columns})
     select ${columns} from jsonb_populate_recordset(null::public.tickets, $1::jsonb)
     returning number, status, customer_name, token`,
    [JSON.stringify(rows)],
  );

  // Enam hari ke belakang, supaya laporan punya isi. Semuanya contoh.
  const perDay = [9, 7, 12, 8, 14, 11];
  await query(
    `insert into public.tickets (service_date, number, customer_name, service_id, service_name, duration_min, price_idr,
        barber_id, status, source, created_at, queued_at, called_at, started_at, finished_at)
     select public.shop_today() - d.back, n, 'Contoh ' || n, s.id, s.name, s.duration_min, s.price_idr,
            b.id, 'done', 'qr', t.at, t.at, t.at + interval '18 minutes', t.at + interval '20 minutes', t.at + interval '50 minutes'
       from (select total, back::int from unnest($1::int[]) with ordinality as u(total, back)) d
       cross join lateral generate_series(1, d.total) as n
       cross join lateral (select (public.shop_today() - d.back + time '10:05') at time zone 'Asia/Jakarta' + n * interval '35 minutes' as at) t
       join (select *, row_number() over (order by sort) - 1 as i from public.services where is_active) s on s.i = (n * n + d.back) % 4
       join (select *, row_number() over (order by chair_no) - 1 as i from public.barbers where is_active) b on b.i = (n + d.back) % 3`,
    [perDay],
  );
  // Wahyu sengaja belum dibayar, supaya kasir punya pekerjaan.
  const [cashier] = await query<{ user_id: string }>("select user_id from public.staff where role = 'cashier' limit 1");
  if (!cashier) throw new Error("Akun kasir tidak ada. Jalankan npm run db:reset.");
  await query(
    `with paid as (
       select t.*, (t.number % 4 = 0)::int as extra, case when t.number % 3 = 0 then 'cash' else 'qris' end as method,
              p.id as product_id, p.name as product_name, p.price_idr as product_price
         from public.tickets t
         cross join (select * from public.products where is_active order by sort limit 1) p
        where t.status = 'done' and t.customer_name <> 'Wahyu'
     ), sale as (
       insert into public.sales (ticket_id, service_date, method, total_idr, cash_received_idr, cashier_id, idempotency_key, request, created_at)
       select id, service_date, method, price_idr + extra * product_price,
              case when method = 'cash' then price_idr + extra * product_price end, $1, gen_random_uuid(), '{}', finished_at + interval '3 minutes'
         from paid returning id, ticket_id
     )
     insert into public.sale_items (sale_id, kind, product_id, name, qty, unit_price_idr, barber_id, commission_pct, commission_idr)
     select sale.id, 'service', null::uuid, p.service_name, 1, p.price_idr, p.barber_id, b.commission_pct, round(p.price_idr * b.commission_pct / 100.0)::int
       from sale join paid p on p.id = sale.ticket_id join public.barbers b on b.id = p.barber_id
     union all
     select sale.id, 'product', p.product_id, p.product_name, 1, p.product_price, null, 0, 0
       from sale join paid p on p.id = sale.ticket_id where p.extra = 1`,
    [cashier.user_id],
  );
  return tickets;
}
