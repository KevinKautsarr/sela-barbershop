import "server-only";
import type { StaffRole } from "@/lib/auth";
import { asStaff } from "@/lib/db";
import { getQueueSnapshot } from "@/lib/queue/snapshot";
import type { Register } from "./types";

export const REGISTER_ROLES: StaffRole[] = ["cashier", "owner"];

/** Memuat nama pelanggan: periksa peran sebelum memanggil. */
export async function getRegister(userId: string): Promise<Register> {
  const [{ serverTime, pollMs }, data] = await Promise.all([
    getQueueSnapshot(),
    asStaff(userId, async (q) => ({
      unpaid: await q<Register["unpaid"][number]>(
        `select t.id, t.number, t.service_date as date, t.service_date = public.shop_today() as today,
                t.customer_name as "customerName", t.service_name as "serviceName", t.price_idr as "priceIdr", b.name as "barberName"
           from public.tickets t join public.barbers b on b.id = t.barber_id
          where t.status = 'done' and t.service_date >= public.shop_today() - 7
            and not exists (select 1 from public.sales s where s.ticket_id = t.id and s.voided_at is null)
          order by t.service_date desc, t.finished_at, t.number`,
      ),
      products: await q<Register["products"][number]>(
        `select id, name, price_idr as "priceIdr", stock from public.products where is_active order by sort, name`,
      ),
      recent: await q<Register["recent"][number]>(
        `select s.id, t.number, s.total_idr as "totalIdr", s.method, s.created_at as "createdAt", s.voided_at is not null as voided,
                (select string_agg(i.name || case when i.qty > 1 then ' x' || i.qty else '' end, ', ' order by i.kind desc, i.name)
                   from public.sale_items i where i.sale_id = s.id) as items
           from public.sales s left join public.tickets t on t.id = s.ticket_id
          where s.service_date = public.shop_today()
          order by s.created_at desc limit 10`,
      ),
    })),
  ]);
  return { ...data, serverTime, pollMs };
}
