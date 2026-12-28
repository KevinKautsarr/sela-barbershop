const idr = new Intl.NumberFormat("id-ID", { maximumFractionDigits: 0 });

const clock = new Intl.DateTimeFormat("id-ID", {
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
  timeZone: "Asia/Jakarta",
});

export function formatIdr(n: number): string {
  return `Rp${idr.format(n)}`;
}

export function formatCount(n: number): string {
  return idr.format(n);
}

const rating = new Intl.NumberFormat("id-ID", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

export function formatRating(average: number): string {
  return rating.format(average);
}

const day = new Intl.DateTimeFormat("id-ID", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });

/** Tanggal toko ("2026-12-24") menjadi "Kam, 24 Des". */
export function formatDate(date: string): string {
  return day.format(new Date(`${date}T00:00:00Z`));
}

/** Jam toko, misalnya "14.32". */
export function formatClock(iso: string): string {
  const parts = clock.formatToParts(new Date(iso));
  const get = (type: "hour" | "minute") => parts.find((p) => p.type === type)?.value ?? "";
  return `${get("hour")}.${get("minute")}`;
}
/** Rentang tunggu tanpa kata pembuka, misalnya "20–40 menit". */
export function formatWait(range: { low: number; high: number } | null): string {
  if (!range) return "Estimasi belum tersedia";
  if (range.low === 0) return `Kurang dari ${range.high} menit`;
  return `${range.low}–${range.high} menit`;
}

const FIVE_MINUTES = 5 * 60_000;

/** Jam giliran untuk orang yang sedang pergi. Dibulatkan 5 menit keluar rentang karena ini perkiraan. */
export function formatTurnTime(serverTime: string, wait: { low: number; high: number }): string {
  const at = (minutes: number, round: (n: number) => number) =>
    formatClock(new Date(round((Date.parse(serverTime) + minutes * 60_000) / FIVE_MINUTES) * FIVE_MINUTES).toISOString());
  const latest = at(wait.high, Math.ceil);
  return wait.low === 0 ? `sebelum pukul ${latest}` : `sekitar pukul ${at(wait.low, Math.floor)}–${latest}`;
}

/** Menerima "45000", "45.000", atau "Rp45.000"; selain itu null. */
export function parseIdr(text: string): number | null {
  const digits = text.trim().replace(/^rp\s*/i, "");
  if (!/^(\d+|\d{1,3}(\.\d{3})+)$/.test(digits)) return null;
  const value = Number(digits.replaceAll(".", ""));
  return Number.isSafeInteger(value) ? value : null;
}
