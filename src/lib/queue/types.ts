export type BarberStatus = "available" | "break" | "off";
export type TicketStatus = "waiting" | "called" | "serving" | "done" | "skipped" | "cancelled";

/** Rentang tunggu dalam menit. */
export type WaitRange = { low: number; high: number };

export type PublicBarber = {
  id: string;
  name: string;
  chairNo: number;
  specialty: string | null;
  photoUrl: string | null;
  status: BarberStatus;
  current: { number: number; status: "called" | "serving"; calledAt: string } | null;
  wait: WaitRange | null;
  rating: { average: number; count: number } | null;
};

export type PublicService = { id: string; name: string; durationMin: number; priceIdr: number };

export type QueueSnapshot = {
  shop: {
    name: string;
    address: string;
    openTime: string;
    closeTime: string;
    /** "unstaffed": jam buka, tetapi semua kapster berstatus Pulang. */
    closed: "closed" | "unstaffed" | "full" | null;
  };
  services: PublicService[];
  barbers: PublicBarber[];
  waitingCount: number;
  nextNumbers: number[];
  anyWait: WaitRange | null;
  serverTime: string;
  /** Jeda sebelum layar mengambil data lagi; panjang saat toko tutup supaya database bisa tidur. */
  pollMs: number;
};

export type TicketView = {
  number: number;
  status: TicketStatus;
  customerName: string;
  serviceName: string;
  priceIdr: number;
  preferredBarberName: string | null;
  preferredUnavailable: boolean;
  barber: { name: string; chairNo: number } | null;
  ahead: number | null;
  wait: WaitRange | null;
  shop: { name: string; address: string };
  /** Batas menunggu setelah dipanggil; null selama belum dipanggil. */
  holdUntil: string | null;
  reviewed: boolean;
  serverTime: string;
  pollMs: number;
};

/** Hasil aksi sekali tekan. */
export type ActionResult = { ok: true } | { ok: false; message: string };

export type JoinField = "service" | "barber" | "name" | "phone" | "note";
export type FormState = { fieldErrors?: Partial<Record<JoinField, string>>; formError?: string };

/** Isian yang dikembalikan jika form dikirim sebelum JavaScript siap, karena halamannya dimuat ulang. */
export type JoinState = FormState & { values?: Record<JoinField, string> };
