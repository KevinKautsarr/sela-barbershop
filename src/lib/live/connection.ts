export type LiveState = "live" | "offline";

/** Kelonggaran untuk jawaban yang lambat dan satu percobaan yang gagal. */
const GRACE = 15_000;

/** Data disebut langsung hanya jika umurnya masih wajar untuk jedanya. */
export function connectionState({ lastOkAt, now, pollMs }: { lastOkAt: number; now: number; pollMs: number }): LiveState {
  return now - lastOkAt > pollMs + GRACE ? "offline" : "live";
}
