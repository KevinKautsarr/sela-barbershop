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

/** Menerima "45000", "45.000", atau "Rp45.000"; selain itu null. */
export function parseIdr(text: string): number | null {
  const digits = text.trim().replace(/^rp\s*/i, "");
  if (!/^(\d+|\d{1,3}(\.\d{3})+)$/.test(digits)) return null;
  const value = Number(digits.replaceAll(".", ""));
  return Number.isSafeInteger(value) ? value : null;
}
