export const POLL_OPEN = 5_000;
/** Lebih panjang dari 5 menit, waktu sepi sebelum database Neon tertidur. */
export const POLL_CLOSED = 10 * 60_000;

const seconds = (time: string) => {
  const [h, m, s] = time.split(":").map(Number);
  return h * 3600 + m * 60 + Math.floor(s || 0);
};

/** Waktu dalam "HH:MM:SS" menurut zona waktu toko. */
export function pollInterval({ time, open, close, active }: { time: string; open: string; close: string; active: boolean }) {
  if (active || (time >= open && time < close)) return POLL_OPEN;
  const untilOpen = (seconds(open) - seconds(time)) * 1000;
  return untilOpen > 0 ? Math.min(POLL_CLOSED, Math.max(POLL_OPEN, untilOpen)) : POLL_CLOSED;
}
