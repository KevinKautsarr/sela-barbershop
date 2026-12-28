export const ranges = { "hari-ini": "Hari ini", "7-hari": "7 hari", "bulan-ini": "Bulan ini" } as const;
export type ReportRange = keyof typeof ranges;

export function parseRange(value: unknown): ReportRange {
  return typeof value === "string" && Object.hasOwn(ranges, value) ? (value as ReportRange) : "hari-ini";
}

/** Tanggal toko, termasuk kedua ujungnya. */
export function rangeDates(range: ReportRange, today: string): { from: string; to: string } {
  if (range === "bulan-ini") return { from: `${today.slice(0, 7)}-01`, to: today };
  if (range === "hari-ini") return { from: today, to: today };
  const from = new Date(`${today}T00:00:00Z`);
  from.setUTCDate(from.getUTCDate() - 6);
  return { from: from.toISOString().slice(0, 10), to: today };
}

/** Angka bulat terdekat di atas nilai tertinggi: 1, 2, 2,5, atau 5 dikali kelipatan sepuluh. */
export function niceMax(value: number): number {
  if (value <= 0) return 1;
  const power = 10 ** Math.floor(Math.log10(value));
  return [1, 2, 2.5, 5, 10].map((step) => step * power).find((top) => top >= value)!;
}
