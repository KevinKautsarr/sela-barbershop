import "server-only";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { remainingMinutes, simulateQueue, toRange, waitForNew, type SimBarber, type SimTicket } from "./estimate";
import type { BarberStatus, PublicBarber, QueueSnapshot, TicketStatus, TicketView } from "./types";

const NEXT_NUMBERS = 5;

type ShopRow = {
  name: string;
  address: string;
  timezone: string;
  open_time: string;
  close_time: string;
  is_open: boolean;
  max_waiting: number;
};
type BarberRow = {
  id: string;
  name: string;
  chair_no: number;
  specialty: string | null;
  photo_url: string | null;
  status: BarberStatus;
};
type ActiveRow = {
  id: string;
  number: number;
  status: "waiting" | "called" | "serving";
  service_date: string;
  duration_min: number;
  preferred_barber_id: string | null;
  barber_id: string | null;
  called_at: string | null;
  started_at: string | null;
};

type State = { shop: ShopRow; barbers: BarberRow[]; active: ActiveRow[]; today: string; now: Date };

function must<T>({ data, error }: { data: T | null; error: { message: string } | null }): T {
  if (error) throw new Error(`Gagal membaca antrean: ${error.message}`);
  return data as T;
}

async function loadState(): Promise<State> {
  // Dicatat sebelum membaca: jawaban yang lambat tidak boleh tampak lebih baru dari isinya.
  const now = new Date();
  const db = createAdminClient();
  const [shop, barbers, active, today] = await Promise.all([
    db
      .from("shop_settings")
      .select("name, address, timezone, open_time, close_time, is_open, max_waiting")
      .single<ShopRow>(),
    db
      .from("barbers")
      .select("id, name, chair_no, specialty, photo_url, status")
      .eq("is_active", true)
      .order("chair_no")
      .returns<BarberRow[]>(),
    db
      .from("tickets")
      .select("id, number, status, service_date, duration_min, preferred_barber_id, barber_id, called_at, started_at")
      .in("status", ["waiting", "called", "serving"])
      .order("queued_at")
      .order("number")
      .returns<ActiveRow[]>(),
    db.rpc("shop_today"),
  ]);
  const date = must<string>(today);
  return {
    shop: must(shop),
    barbers: must(barbers),
    // Sisa kemarin baru ditutup oleh operasi pertama hari ini; jangan ikut dihitung.
    active: must(active).filter((t) => t.service_date === date),
    today: date,
    now,
  };
}

function simulation({ barbers, active, now }: State): { barbers: SimBarber[]; waiting: SimTicket[] } {
  return {
    barbers: barbers.map((b) => {
      const held = active.find((t) => t.barber_id === b.id && t.status !== "waiting");
      return {
        id: b.id,
        status: b.status,
        busyMinutes:
          held && held.status !== "waiting"
            ? remainingMinutes(
                { status: held.status, durationMin: held.duration_min, startedAt: held.started_at },
                now,
              )
            : 0,
      };
    }),
    waiting: active
      .filter((t) => t.status === "waiting")
      .map((t) => ({ id: t.id, preferredBarberId: t.preferred_barber_id, durationMin: t.duration_min })),
  };
}

function withinHours(shop: ShopRow, now: Date): boolean {
  const time = new Intl.DateTimeFormat("en-GB", {
    timeZone: shop.timezone,
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).format(now);
  return time >= shop.open_time && time < shop.close_time;
}

const shortTime = (time: string) => time.slice(0, 5).replace(":", ".");

/** Data untuk semua layar publik. Jangan menambah data pelanggan di sini. */
export async function getQueueSnapshot(): Promise<QueueSnapshot> {
  const db = createAdminClient();
  const [state, services] = await Promise.all([
    loadState(),
    db.from("services").select("id, name, duration_min, price_idr").eq("is_active", true).order("sort"),
  ]);
  const { shop, active, now } = state;
  const sim = simulation(state);
  const order = simulateQueue(sim.barbers, sim.waiting);
  const numberOf = new Map(active.map((t) => [t.id, t.number]));

  let closed: QueueSnapshot["shop"]["closed"] = null;
  if (!shop.is_open || !withinHours(shop, now)) closed = "closed";
  else if (sim.waiting.length >= shop.max_waiting) closed = "full";

  return {
    shop: {
      name: shop.name,
      address: shop.address,
      openTime: shortTime(shop.open_time),
      closeTime: shortTime(shop.close_time),
      closed,
    },
    services: must(services).map((s) => ({
      id: s.id,
      name: s.name,
      durationMin: s.duration_min,
      priceIdr: s.price_idr,
    })),
    barbers: state.barbers.map((b): PublicBarber => {
      const held = active.find((t) => t.barber_id === b.id && t.status !== "waiting");
      return {
        id: b.id,
        name: b.name,
        chairNo: b.chair_no,
        specialty: b.specialty,
        photoUrl: b.photo_url,
        status: b.status,
        current:
          held && held.status !== "waiting"
            ? { number: held.number, status: held.status, calledAt: held.called_at ?? now.toISOString() }
            : null,
        wait: waitForNew(sim.barbers, sim.waiting, b.id),
      };
    }),
    waitingCount: sim.waiting.length,
    // Map mempertahankan urutan pemanggilan. Kosong jika semua kapster istirahat; pakai urutan antre.
    nextNumbers: (order.size > 0 ? [...order.keys()] : sim.waiting.map((t) => t.id)).slice(0, NEXT_NUMBERS).map((id) => numberOf.get(id)!),
    anyWait: waitForNew(sim.barbers, sim.waiting, null),
    serverTime: now.toISOString(),
  };
}

type TicketRow = {
  id: string;
  number: number;
  status: TicketStatus;
  service_date: string;
  customer_name: string;
  service_name: string;
  price_idr: number;
  preferred_barber_id: string | null;
  preferred: { name: string } | null;
  barber: { name: string; chair_no: number } | null;
};

export async function getTicketView(token: string): Promise<TicketView | null> {
  if (!z.uuid().safeParse(token).success) return null;
  const db = createAdminClient();
  const [found, state] = await Promise.all([
    db
      .from("tickets")
      .select(
        `id, number, status, service_date, customer_name, service_name, price_idr, preferred_barber_id,
         preferred:barbers!tickets_preferred_barber_id_fkey (name),
         barber:barbers!tickets_barber_id_fkey (name, chair_no)`,
      )
      .eq("token", token)
      .maybeSingle<TicketRow>(),
    loadState(),
  ]);
  const ticket = must(found);
  if (!ticket) return null;

  const unfinished = ["waiting", "called", "serving"].includes(ticket.status);
  const status = unfinished && ticket.service_date !== state.today ? "cancelled" : ticket.status;
  const waiting = status === "waiting";
  const sim = simulation(state);
  const position = waiting ? simulateQueue(sim.barbers, sim.waiting).get(ticket.id) : undefined;
  const preferred = state.barbers.find((b) => b.id === ticket.preferred_barber_id);

  return {
    number: ticket.number,
    status,
    customerName: ticket.customer_name,
    serviceName: ticket.service_name,
    priceIdr: ticket.price_idr,
    preferredBarberName: ticket.preferred?.name ?? null,
    preferredUnavailable: waiting && ticket.preferred_barber_id !== null && preferred?.status !== "available",
    barber: ticket.barber && { name: ticket.barber.name, chairNo: ticket.barber.chair_no },
    ahead: position?.ahead ?? null,
    wait: position ? toRange(position.startMin) : null,
    serverTime: state.now.toISOString(),
  };
}
