import type { BarberStatus, WaitRange } from "./types";

export type SimBarber = { id: string; status: BarberStatus; busyMinutes: number };
export type SimTicket = { id: string; preferredBarberId: string | null; durationMin: number };
export type SimResult = { startMin: number; ahead: number };

const MIN_REMAINING = 5;
const STEP = 5;

/**
 * Meniru call_next di database: kapster yang paling cepat kosong memanggil
 * nomor pertama yang memilih dirinya atau siapa saja. Nomor yang tidak bisa
 * dilayani siapa pun tidak ada di hasil.
 */
export function simulateQueue(barbers: SimBarber[], waiting: SimTicket[]): Map<string, SimResult> {
  const chairs = barbers.filter((b) => b.status === "available").map((b) => ({ id: b.id, freeAt: b.busyMinutes }));
  const remaining = [...waiting];
  const result = new Map<string, SimResult>();

  for (;;) {
    let next: { chair: (typeof chairs)[number]; index: number } | null = null;
    for (const chair of chairs) {
      const index = remaining.findIndex((t) => t.preferredBarberId === null || t.preferredBarberId === chair.id);
      if (index !== -1 && (next === null || chair.freeAt < next.chair.freeAt)) next = { chair, index };
    }
    if (next === null) return result;

    const [ticket] = remaining.splice(next.index, 1);
    result.set(ticket.id, { startMin: next.chair.freeAt, ahead: result.size });
    next.chair.freeAt += ticket.durationMin;
  }
}

/** Rentang 80% sampai 125%, dibulatkan ke luar per 5 menit. */
export function toRange(startMin: number): WaitRange {
  const low = Math.floor((startMin * 80) / 100 / STEP) * STEP;
  const high = Math.ceil((startMin * 125) / 100 / STEP) * STEP;
  return { low, high: Math.max(high, STEP) };
}

/** Estimasi bagi pelanggan yang akan mengambil nomor sekarang. */
export function waitForNew(
  barbers: SimBarber[],
  waiting: SimTicket[],
  preferredBarberId: string | null,
): WaitRange | null {
  const id = "nomor-baru";
  const result = simulateQueue(barbers, [...waiting, { id, preferredBarberId, durationMin: 0 }]).get(id);
  return result ? toRange(result.startMin) : null;
}

export function remainingMinutes(
  ticket: { status: "called" | "serving"; durationMin: number; startedAt: string | null },
  now: Date,
): number {
  if (ticket.status === "called" || ticket.startedAt === null) return ticket.durationMin;
  const elapsed = (now.getTime() - new Date(ticket.startedAt).getTime()) / 60_000;
  return Math.max(ticket.durationMin - elapsed, MIN_REMAINING);
}
