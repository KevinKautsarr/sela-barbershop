const messages = {
  SHOP_CLOSED: "Antrean sedang tutup.",
  UNSTAFFED: "Belum ada kapster yang bertugas. Coba lagi sebentar lagi.",
  QUEUE_FULL: "Antrean penuh untuk saat ini. Coba lagi sebentar lagi.",
  SERVICE_UNAVAILABLE: "Layanan ini sedang tidak tersedia.",
  BARBER_UNAVAILABLE: "Kapster ini sedang tidak menerima pelanggan. Pilih yang lain.",
  ALREADY_QUEUED: "Kamu sudah punya nomor aktif.",
  INVALID_NAME: "Isi nama panggilan, maksimal 40 karakter.",
  NOT_STAFF: "Akun ini tidak punya akses.",
  BARBER_BUSY: "Selesaikan pelanggan sekarang dulu.",
  INVALID_TRANSITION: "Status nomor ini sudah berubah. Lihat data terbaru.",
  NOT_FOUND: "Nomor tidak ditemukan.",
  OUT_OF_STOCK: "Stok tidak cukup. Periksa jumlah produk.",
  NOT_PAYABLE: "Nomor ini belum selesai dilayani.",
  ALREADY_PAID: "Nomor ini sudah dibayar.",
  CASH_TOO_LOW: "Uang diterima kurang dari total.",
  EMPTY_SALE: "Pilih nomor atau produk dulu.",
  INVALID_ITEM: "Ada produk yang tidak bisa dijual. Muat ulang daftar.",
  PRICE_CHANGED: "Harga baru saja berubah. Periksa totalnya, lalu catat lagi.",
  ALREADY_REVIEWED: "Kamu sudah memberi ulasan. Terima kasih.",
  INVALID_REVIEW: "Pilih 1 sampai 5 bintang. Komentar maksimal 280 karakter.",
  KEY_REUSED: "Pembayaran sebelumnya sudah tercatat. Periksa daftar transaksi sebelum mencatat lagi.",
  UNKNOWN: "Belum berhasil. Coba lagi.",
} as const;

export type QueueErrorCode = Exclude<keyof typeof messages, "UNKNOWN">;

/** Fungsi SQL melempar kode ini sebagai pesan; selain itu dianggap UNKNOWN. */
export function toQueueError(error: unknown): QueueErrorCode | "UNKNOWN" {
  if (typeof error !== "object" || error === null || !("message" in error)) return "UNKNOWN";
  const { message } = error;
  return typeof message === "string" && Object.hasOwn(messages, message) ? (message as QueueErrorCode) : "UNKNOWN";
}

export function queueErrorMessage(code: QueueErrorCode | "UNKNOWN"): string {
  return messages[code];
}
