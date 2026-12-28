import "server-only";
import { z } from "zod";
import { query } from "@/lib/db";
import { isDemo } from "@/lib/demo/mode";
import { remainingMinutes, simulateQueue, toRange, waitForNew, type SimBarber, type SimTicket } from "./estimate";
import { pollInterval } from "./poll";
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
  grace_minutes: number;
};
type BarberRow = {
  id: string;
  name: string;
  chair_no: number;
  specialty: string | null;
  photo_url: string | null;
  status: BarberStatus;
  rating: { average: number; count: number } | null;
};
type ActiveRow = {
  id: string;
  number: number;
  status: "waiting" | "called" | "serving";
  duration_min: number;
  preferred_barber_id: string | null;
  barber_id: string | null;
  called_at: string | null;
  started_at: string | null;
};

type ServiceRow = { id: string; name: string; duration_min: number; price_idr: number };

type Loaded = { shop: ShopRow; barbers: BarberRow[]; services: ServiceRow[]; active: ActiveRow[]; today: string; stale: boolean | null };
type State = Loaded & { now: Date };

/** Satu perjalanan ke database, karena setiap layar memintanya tiap beberapa detik. */
async function loadState(): Promise<State> {
  // Dicatat sebelum membaca: jawaban yang lambat tidak boleh tampak lebih baru dari isinya.
  const now = new Date();
  const [state] = await query<Loaded>(`
    select public.shop_today() as today,
      ${isDemo ? "(select filled_at <= now() - interval '2 hours' from public.demo_state where id = 1)" : "false"} as stale,
      (select to_json(s) from (
        select name, address, timezone, open_time, close_time, is_open, max_waiting, grace_minutes from public.shop_settings where id = 1
      ) s) as shop,
      (select coalesce(json_agg(b order by b.chair_no), '[]') from (
        select id, name, chair_no, specialty, photo_url, status, (
            select json_build_object('average', round(avg(r.rating), 1), 'count', count(*))
              from public.reviews r where r.barber_id = barbers.id having count(*) > 0) as rating
          from public.barbers where is_active
      ) b) as barbers,
      (select coalesce(json_agg(json_build_object(
          'id', id, 'name', name, 'duration_min', duration_min, 'price_idr', price_idr) order by sort), '[]')
        from public.services where is_active) as services,
      -- Sisa kemarin baru ditutup oleh operasi pertama hari ini; jangan ikut dihitung.
      (select coalesce(json_agg(json_build_object(
          'id', id, 'number', number, 'status', status, 'duration_min', duration_min,
          'preferred_barber_id', preferred_barber_id, 'barber_id', barber_id,
          'called_at', called_at, 'started_at', started_at) order by queued_at, number), '[]')
        from public.tickets
        where status in ('waiting', 'called', 'serving') and service_date = public.shop_today()) as active`);
  return { ...state, now };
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

function shopTime(shop: ShopRow, now: Date): string {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: shop.timezone,
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).format(now);
}

const withinHours = (shop: ShopRow, time: string) => time >= shop.open_time && time < shop.close_time;

function pollMs({ shop, active, now, stale }: State): number {
  return pollInterval({
    time: shopTime(shop, now),
    open: shop.open_time,
    close: shop.close_time,
    active: active.length > 0,
    stale: stale ?? false,
  });
}

const shortTime = (time: string) => time.slice(0, 5).replace(":", ".");

/** Data untuk semua layar publik. Jangan menambah data pelanggan di sini. */
export async function getQueueSnapshot(): Promise<QueueSnapshot> {
  const state = await loadState();
  const { shop, active, now } = state;
  const sim = simulation(state);
  const order = simulateQueue(sim.barbers, sim.waiting);
  const numberOf = new Map(active.map((t) => [t.id, t.number]));

  let closed: QueueSnapshot["shop"]["closed"] = null;
  if (!shop.is_open || !withinHours(shop, shopTime(shop, now))) closed = "closed";
  else if (state.barbers.every((b) => b.status === "off")) closed = "unstaffed";
  else if (sim.waiting.length >= shop.max_waiting) closed = "full";

  return {
    shop: {
      name: shop.name,
      address: shop.address,
      openTime: shortTime(shop.open_time),
      closeTime: shortTime(shop.close_time),
      closed,
    },
    services: state.services.map((s) => ({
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
        rating: b.rating,
      };
    }),
    waitingCount: sim.waiting.length,
    // Map mempertahankan urutan pemanggilan. Kosong jika semua kapster istirahat; pakai urutan antre.
    nextNumbers: (order.size > 0 ? [...order.keys()] : sim.waiting.map((t) => t.id)).slice(0, NEXT_NUMBERS).map((id) => numberOf.get(id)!),
    anyWait: waitForNew(sim.barbers, sim.waiting, null),
    serverTime: now.toISOString(),
    pollMs: pollMs(state),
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
  preferred_name: string | null;
  barber_name: string | null;
  barber_chair: number | null;
  called_at: string | null;
  reviewed: boolean;
};

export async function getTicketView(token: string): Promise<TicketView | null> {
  if (!z.uuid().safeParse(token).success) return null;
  const [[ticket], state] = await Promise.all([
    query<TicketRow>(
      `select t.id, t.number, t.status, t.service_date, t.customer_name, t.service_name, t.price_idr,
              t.preferred_barber_id, p.name as preferred_name, b.name as barber_name, b.chair_no as barber_chair, t.called_at,
              exists (select 1 from public.reviews r where r.ticket_id = t.id) as reviewed
         from public.tickets t
         left join public.barbers p on p.id = t.preferred_barber_id
         left join public.barbers b on b.id = t.barber_id
        where t.token = $1`,
      [token],
    ),
    loadState(),
  ]);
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
    preferredBarberName: ticket.preferred_name,
    preferredUnavailable: waiting && ticket.preferred_barber_id !== null && preferred?.status !== "available",
    barber: ticket.barber_name === null ? null : { name: ticket.barber_name, chairNo: ticket.barber_chair! },
    ahead: position?.ahead ?? null,
    wait: position ? toRange(position.startMin) : null,
    shop: { name: state.shop.name, address: state.shop.address },
    holdUntil:
      status === "called" && ticket.called_at
        ? new Date(new Date(ticket.called_at).getTime() + state.shop.grace_minutes * 60_000).toISOString()
        : null,
    reviewed: ticket.reviewed,
    serverTime: state.now.toISOString(),
    pollMs: pollMs(state),
  };
}
