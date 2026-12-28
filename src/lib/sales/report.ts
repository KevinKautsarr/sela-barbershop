import "server-only";
import { asStaff } from "@/lib/db";
import { rangeDates, type ReportRange } from "./range";
import type { RecentSale } from "./types";

export type SalesReport = {
  revenueIdr: number;
  serviceIdr: number;
  productIdr: number;
  cashIdr: number;
  qrisIdr: number;
  saleCount: number;
  daily: { date: string; revenueIdr: number }[];
  topServices: { name: string; count: number; revenueIdr: number }[];
  barbers: { id: string; name: string; heads: number; revenueIdr: number; commissionIdr: number }[];
  avgWaitMin: number | null;
  skippedCount: number;
};

export const SALE_LIMIT = 50;

/** Satu transaksi database: angka dan daftar transaksinya tidak bisa saling berbeda. */
export function getReport(userId: string, range: ReportRange) {
  return asStaff(userId, async (q) => {
    const [{ today }] = await q<{ today: string }>("select public.shop_today() as today");
    const { from, to } = rangeDates(range, today);
    const [{ report }] = await q<{ report: SalesReport }>("select public.sales_report($1, $2) as report", [from, to]);
    const sales = await q<RecentSale & { date: string }>(
      `select s.id, t.number, s.service_date as date, s.total_idr as "totalIdr", s.method, s.created_at as "createdAt",
              s.voided_at is not null as voided,
              (select string_agg(i.name || case when i.qty > 1 then ' x' || i.qty else '' end, ', ' order by i.kind desc, i.name)
                 from public.sale_items i where i.sale_id = s.id) as items
         from public.sales s left join public.tickets t on t.id = s.ticket_id
        where s.service_date between $1 and $2
        order by s.created_at desc limit $3`,
      [from, to, SALE_LIMIT],
    );
    return { from, to, report, sales };
  });
}
