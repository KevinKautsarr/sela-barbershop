"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { attemptAsStaff } from "@/lib/auth";
import { formatCount, parseIdr } from "@/lib/format";
import { queueErrorMessage, toQueueError } from "@/lib/queue/errors";
import { demoLocked, fieldErrors, finish } from "../save";
import type { EditState } from "../use-editor";

const MAX_STOCK = 1000;
const name = "Isi nama produk, maksimal 60 karakter.";
const price = "Isi harga antara Rp0 dan Rp10.000.000.";
const stock = `Isi stok antara 0 dan ${formatCount(MAX_STOCK)}.`;
const amount = `Isi jumlah antara 1 dan ${formatCount(MAX_STOCK)}.`;

const Product = z.object({
  name: z.string().trim().min(1, name).max(60, name),
  price: z.string().transform(parseIdr).pipe(z.int(price).min(0, price).max(10_000_000, price)),
});
const NewProduct = Product.extend({
  stock: z.string().transform(parseIdr).pipe(z.int(stock).min(0, stock).max(MAX_STOCK, stock)),
});
const Amount = z.string().transform(parseIdr).pipe(z.int(amount).min(1, amount).max(MAX_STOCK, amount));

export async function addProductAction(form: FormData): Promise<EditState> {
  const locked = demoLocked();
  if (locked) return locked;
  const parsed = NewProduct.safeParse(Object.fromEntries(form));
  if (!parsed.success) return fieldErrors(parsed.error);
  const { name, price, stock } = parsed.data;
  return finish(
    await attemptAsStaff((q) =>
      q(
        `insert into public.products (name, price_idr, stock, sort)
         select $1, $2, $3, coalesce(max(sort), 0) + 1 from public.products returning id`,
        [name, price, stock],
      ),
    ),
  );
}

export async function saveProductAction(id: string, form: FormData): Promise<EditState> {
  const locked = demoLocked();
  if (locked) return locked;
  const parsed = Product.safeParse(Object.fromEntries(form));
  if (!parsed.success) return fieldErrors(parsed.error);
  const { name, price } = parsed.data;
  return finish(
    await attemptAsStaff((q) =>
      q("update public.products set name = $2, price_idr = $3, is_active = $4 where id = $1 returning id", [
        id,
        name,
        price,
        form.get("active") === "on",
      ]),
    ),
  );
}

/** Mengembalikan pesan kesalahan, atau null jika berhasil. */
export async function adjustStockAction(id: string, text: string, direction: 1 | -1): Promise<string | null> {
  const parsed = Amount.safeParse(text);
  if (!parsed.success) return amount;
  const delta = direction === -1 ? -parsed.data : parsed.data;
  const { error } = await attemptAsStaff((q) => q("select id from public.adjust_stock($1, $2)", [id, delta]));
  if (!error) {
    revalidatePath("/kelola", "layout");
    return null;
  }
  const code = error.code === "42501" ? "NOT_STAFF" : toQueueError(error);
  if (code === "OUT_OF_STOCK") {
    revalidatePath("/kelola", "layout");
    const { data } = await attemptAsStaff((q) => q<{ stock: number }>("select stock from public.products where id = $1", [id]));
    if (data?.length) return `Stok hanya ${formatCount(data[0].stock)}.`;
  }
  if (code === "UNKNOWN") console.error("stok", error);
  return queueErrorMessage(code);
}
