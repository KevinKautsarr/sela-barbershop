"use server";

import { z } from "zod";
import { attemptAsStaff } from "@/lib/auth";
import { queueErrorMessage, toQueueError, type QueueErrorCode } from "@/lib/queue/errors";

const Input = z.object({
  ticketId: z.uuid().nullable(),
  products: z.array(z.object({ productId: z.uuid(), qty: z.int().min(1).max(100) })).max(100),
  method: z.enum(["cash", "qris"]),
  cashReceived: z.int().min(0).max(2_000_000_000).nullable(),
  /** Total yang dilihat kasir, untuk menolak harga yang berubah di tengah jalan. */
  expectedTotal: z.int().min(0),
  idempotencyKey: z.uuid(),
});

export type CheckoutResult =
  | { ok: true; totalIdr: number; changeIdr: number | null }
  | { ok: false; code: QueueErrorCode | "UNKNOWN"; message: string };

type Row = { total_idr: number; cash_received_idr: number | null; voided: boolean; fresh: boolean };

/** Peran, harga, stok, dan jumlah uang diperiksa oleh fungsi SQL. */
export async function checkoutAction(input: z.infer<typeof Input>): Promise<CheckoutResult> {
  const refuse = (code: QueueErrorCode | "UNKNOWN"): CheckoutResult => ({ ok: false, code, message: queueErrorMessage(code) });
  const parsed = Input.safeParse(input);
  if (!parsed.success) return refuse("INVALID_ITEM");
  const { ticketId, products, method, cashReceived, expectedTotal, idempotencyKey } = parsed.data;

  const { data, error } = await attemptAsStaff(async (q) => {
    const rows = await q<Row>(
      `select total_idr, cash_received_idr, voided_at is not null as voided, created_at = now() as fresh
         from public.checkout($1, $2, $3, $4, $5)`,
      [ticketId, JSON.stringify(products.map((p) => ({ product_id: p.productId, qty: p.qty }))), method, cashReceived, idempotencyKey],
    );
    // Melempar di sini membatalkan transaksinya. Kiriman ulang sudah tercatat, jadi tidak diperiksa lagi.
    if (rows[0].fresh && rows[0].total_idr !== expectedTotal) throw new Error("PRICE_CHANGED");
    if (rows[0].voided) throw new Error("KEY_REUSED");
    return rows;
  });
  if (error) {
    const code = error.code === "42501" ? "NOT_STAFF" : toQueueError(error);
    if (code === "UNKNOWN") console.error("checkout", error);
    return refuse(code);
  }
  const [sale] = data;
  return {
    ok: true,
    totalIdr: sale.total_idr,
    changeIdr: sale.cash_received_idr === null ? null : sale.cash_received_idr - sale.total_idr,
  };
}
