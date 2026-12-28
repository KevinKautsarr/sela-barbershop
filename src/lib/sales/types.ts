export type UnpaidTicket = {
  id: string;
  number: number;
  /** Tanggal toko, "2026-12-24". */
  date: string;
  today: boolean;
  customerName: string;
  serviceName: string;
  priceIdr: number;
  barberName: string;
};

export type Product = { id: string; name: string; priceIdr: number; stock: number };

export type RecentSale = {
  id: string;
  number: number | null;
  items: string;
  totalIdr: number;
  method: PayMethod;
  createdAt: string;
  voided: boolean;
};

export type PayMethod = "cash" | "qris";
export const methodName: Record<PayMethod, string> = { cash: "Tunai", qris: "QRIS" };

export type Register = { unpaid: UnpaidTicket[]; products: Product[]; recent: RecentSale[]; serverTime: string; pollMs: number };
