"use server";

import { z } from "zod";
import { parseIdr } from "@/lib/format";
import { attemptAsStaff } from "@/lib/auth";
import { demoLocked, fieldErrors, finish } from "../save";
import type { EditState } from "../use-editor";

const name = "Isi nama layanan, maksimal 60 karakter.";
const duration = "Isi durasi antara 5 dan 240 menit.";
const price = "Isi harga antara Rp0 dan Rp10.000.000.";

const Service = z.object({
  name: z.string().trim().min(1, name).max(60, name),
  duration: z.string().trim().regex(/^\d+$/, duration).transform(Number).pipe(z.int().min(5, duration).max(240, duration)),
  price: z.string().transform(parseIdr).pipe(z.int(price).min(0, price).max(10_000_000, price)),
});

export async function saveServiceAction(id: string | null, form: FormData): Promise<EditState> {
  const locked = demoLocked();
  if (locked) return locked;
  const parsed = Service.safeParse(Object.fromEntries(form));
  if (!parsed.success) return fieldErrors(parsed.error);
  const { name, duration, price } = parsed.data;

  return finish(
    await attemptAsStaff((q) =>
      id
        ? q(
            "update public.services set name = $2, duration_min = $3, price_idr = $4, is_active = $5 where id = $1 returning id",
            [id, name, duration, price, form.get("active") === "on"],
          )
        : q(
            `insert into public.services (name, duration_min, price_idr, sort)
             select $1, $2, $3, coalesce(max(sort), 0) + 1 from public.services returning id`,
            [name, duration, price],
          ),
    ),
  );
}
