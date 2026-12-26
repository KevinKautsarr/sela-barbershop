import type { PublicBarber, QueueSnapshot } from "./types";

type Shop = QueueSnapshot["shop"];

/** Kalimat lengkap untuk yang ingin mengambil nomor; null selama antrean dibuka. */
export function closedMessage({ closed, openTime }: Pick<Shop, "closed" | "openTime">): string | null {
  switch (closed) {
    case "closed":
      return `Antrean sedang tutup. Buka lagi pukul ${openTime}.`;
    case "unstaffed":
      return "Belum ada kapster yang bertugas. Coba lagi sebentar lagi.";
    case "full":
      return "Antrean penuh untuk saat ini. Coba lagi sebentar lagi.";
    case null:
      return null;
  }
}

/** Pengganti perkiraan waktu di papan angka. */
export const closedLabels = {
  closed: "Antrean sedang tutup",
  unstaffed: "Belum ada kapster yang bertugas",
  full: "Antrean penuh",
} as const;

/** Tutup dan tidak ada lagi yang harus dilayani. Yang sudah mengantre tetap dilayani setelah tutup. */
export function isResting({ shop, waitingCount }: Pick<QueueSnapshot, "shop" | "waitingCount">): boolean {
  return shop.closed === "closed" && waitingCount === 0;
}

/** Keterangan kursi yang sedang tidak memegang nomor. */
export function idleLabel(barber: PublicBarber, resting: boolean, ready: string): string {
  if (barber.status === "off") return "Tidak bertugas";
  if (resting) return "Tutup";
  return barber.status === "break" ? "Istirahat" : ready;
}
