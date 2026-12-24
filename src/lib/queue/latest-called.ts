import type { PublicBarber } from "./types";

/** Kapster dengan panggilan terbaru yang belum mulai dilayani. */
export function latestCalled(barbers: PublicBarber[]): PublicBarber | null {
  return barbers
    .filter((b) => b.current?.status === "called")
    .reduce<PublicBarber | null>(
      (latest, b) => (!latest || b.current!.calledAt > latest.current!.calledAt ? b : latest),
      null,
    );
}
