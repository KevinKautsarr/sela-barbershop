import type { Query } from "@/lib/db/core";
import { fillDay } from "./fill";

/** Toko demo buka sepanjang hari, karena pengunjungnya bisa datang kapan saja. */
export const DEMO_HOURS = { open: "00:00", close: "23:59:59" };

/** Database ini tidak ditandai demo. */
export const DEMO_NOT_READY = "DEMO_NOT_READY";

type Transaction = <T>(run: (q: Query) => Promise<T>) => Promise<T>;

/** Mengisi ulang data contoh yang sudah basi. Tanpa penanda di demo_state, tidak ada yang disentuh. */
export function refreshDemo(transaction: Transaction): Promise<boolean> {
  return transaction(async (q) => {
    // Kunci barisnya: orang kedua yang datang bersamaan menunggu, lalu melihat data yang sudah baru.
    const [state] = await q<{ due: boolean }>(
      `select filled_at <= now() - interval '60 minutes' or service_date <> public.shop_today() as due
         from public.demo_state where id = 1 for update`,
    );
    if (!state) throw new Error(DEMO_NOT_READY);
    if (!state.due) return false;
    await fillDay(q, DEMO_HOURS);
    await q("update public.demo_state set filled_at = now(), service_date = public.shop_today() where id = 1");
    return true;
  });
}
