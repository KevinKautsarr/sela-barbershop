"use server";

import { z } from "zod";
import { attemptAsStaff } from "@/lib/auth";
import { demoLocked, fieldErrors, finish } from "../save";
import type { EditState } from "../use-editor";

const whole = (min: number, max: number, message: string) =>
  z.string().trim().regex(/^\d+$/, message).transform(Number).pipe(z.int().min(min, message).max(max, message));
const time = (message: string) => z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, message);

const Shop = z
  .object({
    name: z.string().trim().min(1, "Isi nama toko.").max(60, "Nama toko maksimal 60 karakter."),
    address: z.string().trim().min(1, "Isi alamat toko.").max(200, "Alamat maksimal 200 karakter."),
    open: time("Isi jam buka."),
    close: time("Isi jam tutup."),
    maxWaiting: whole(1, 200, "Isi antara 1 dan 200 orang."),
    grace: whole(1, 60, "Isi antara 1 dan 60 menit."),
  })
  .refine((s) => s.close > s.open, { path: ["close"], message: "Jam tutup harus setelah jam buka." });

export async function saveShopAction(form: FormData): Promise<EditState> {
  const locked = demoLocked();
  if (locked) return locked;
  const parsed = Shop.safeParse(Object.fromEntries(form));
  if (!parsed.success) return fieldErrors(parsed.error);
  const { name, address, open, close, maxWaiting, grace } = parsed.data;
  return finish(
    await attemptAsStaff((q) =>
      q(
        `update public.shop_settings set name = $1, address = $2, open_time = $3, close_time = $4,
                max_waiting = $5, grace_minutes = $6 where id = 1 returning id`,
        [name, address, open, close, maxWaiting, grace],
      ),
    ),
  );
}

export async function setOpenAction(isOpen: boolean): Promise<EditState> {
  const locked = demoLocked();
  if (locked) return locked;
  return finish(
    await attemptAsStaff((q) => q("update public.shop_settings set is_open = $1 where id = 1 returning id", [isOpen])),
  );
}
