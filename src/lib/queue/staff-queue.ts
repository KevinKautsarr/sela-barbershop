import "server-only";
import { createServerClient } from "@/lib/supabase/server";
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
};

/** Memakai sesi staf: jika RLS menolak, tidak ada data pelanggan yang keluar. */
export async function getStaffQueue(): Promise<StaffQueue> {
  const client = await createServerClient();
  const [snapshot, today, shop] = await Promise.all([
    getQueueSnapshot(),
    client.rpc("shop_today"),
    client.from("shop_settings").select("grace_minutes").single(),
  ]);
  if (today.error) throw new Error(today.error.message);
  if (shop.error) throw new Error(shop.error.message);

  const { data, error } = await client
    .from("tickets")
    .select(
      "id, number, status, customer_name, phone, note, service_name, duration_min, preferred_barber_id, barber_id, called_at",
    )
    .eq("service_date", today.data)
    .in("status", ["waiting", "called", "serving", "skipped"])
    .order("queued_at")
    .order("number");
  if (error) throw new Error(error.message);

  return {
    barbers: snapshot.barbers,
    services: snapshot.services,
    graceMinutes: shop.data.grace_minutes,
    serverTime: snapshot.serverTime,
    tickets: data.map((t) => ({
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
