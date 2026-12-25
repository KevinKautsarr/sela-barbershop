import "server-only";
import { asStaff } from "@/lib/db";
import { getQueueSnapshot } from "./snapshot";
import type { PublicBarber, PublicService, TicketStatus } from "./types";

export type StaffTicket = {
  id: string;
  number: number;
  status: TicketStatus;
  customerName: string;
  phone: string | null;
  note: string | null;
  serviceName: string;
  durationMin: number;
  preferredBarberId: string | null;
  barberId: string | null;
  calledAt: string | null;
};

export type StaffQueue = {
  barbers: PublicBarber[];
  services: PublicService[];
  /** Nomor hari ini yang masih butuh perhatian, sesuai urutan antrean. */
  tickets: StaffTicket[];
  graceMinutes: number;
  serverTime: string;
  pollMs: number;
};

type Row = {
  id: string;
  number: number;
  status: TicketStatus;
  customer_name: string;
  phone: string | null;
  note: string | null;
  service_name: string;
  duration_min: number;
  preferred_barber_id: string | null;
  barber_id: string | null;
  called_at: string | null;
};

/** Memakai sesi staf: jika RLS menolak, tidak ada data pelanggan yang keluar. */
export async function getStaffQueue(userId: string): Promise<StaffQueue> {
  const [snapshot, { shop, tickets }] = await Promise.all([
    getQueueSnapshot(),
    asStaff(userId, async (q) => ({
      shop: await q<{ grace_minutes: number }>("select grace_minutes from public.shop_settings where id = 1"),
      tickets: await q<Row>(
        `select id, number, status, customer_name, phone, note, service_name, duration_min,
                preferred_barber_id, barber_id, called_at
           from public.tickets
          where service_date = public.shop_today() and status in ('waiting', 'called', 'serving', 'skipped')
          order by queued_at, number`,
      ),
    })),
  ]);
  // Dinonaktifkan di antara dua bacaan: RLS sudah menyembunyikan semuanya.
  if (shop.length === 0) throw new Error("Akses staf sudah dicabut.");

  return {
    barbers: snapshot.barbers,
    services: snapshot.services,
    graceMinutes: shop[0].grace_minutes,
    serverTime: snapshot.serverTime,
    pollMs: snapshot.pollMs,
    tickets: tickets.map((t) => ({
      id: t.id,
      number: t.number,
      status: t.status,
      customerName: t.customer_name,
      phone: t.phone,
      note: t.note,
      serviceName: t.service_name,
      durationMin: t.duration_min,
      preferredBarberId: t.preferred_barber_id,
      barberId: t.barber_id,
      calledAt: t.called_at,
    })),
  };
}
