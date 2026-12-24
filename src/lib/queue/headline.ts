import type { TicketView } from "./types";

/** Satu kalimat yang menjawab "sekarang aku harus apa?". */
export function ticketHeadline(view: TicketView): string {
  switch (view.status) {
    case "waiting":
      if (view.ahead === null) {
        return view.preferredUnavailable
          ? `${view.preferredBarberName} sedang tidak menerima pelanggan.`
          : "Belum ada kapster yang siap.";
      }
      return view.ahead === 0 ? "Kamu berikutnya. Merapat ke toko, ya." : `${view.ahead} orang lagi sebelum kamu`;
    case "called":
      return `Giliranmu. Silakan ke Kursi ${view.barber?.chairNo}, ${view.barber?.name}.`;
    case "serving":
      return `Sedang dilayani ${view.barber?.name}.`;
    case "done":
      return "Selesai. Terima kasih sudah mampir.";
    case "skipped":
      return "Nomormu terlewat. Temui petugas untuk masuk antrean lagi.";
    case "cancelled":
      return "Nomormu sudah dibatalkan.";
  }
}
