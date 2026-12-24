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
