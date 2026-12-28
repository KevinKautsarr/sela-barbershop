"use server";

import { z } from "zod";
import { attemptAsStaff } from "@/lib/auth";
import { demoLocked, fieldErrors, finish } from "../save";
import type { EditState } from "../use-editor";

const nameError = "Isi nama kapster, maksimal 40 karakter.";
const chairError = "Isi nomor kursi antara 1 dan 99.";
const commissionError = "Isi komisi antara 0 dan 100 persen.";

const Barber = z.object({
  name: z.string().trim().min(1, nameError).max(40, nameError),
  chair: z.string().trim().regex(/^\d+$/, chairError).transform(Number).pipe(z.int().min(1, chairError).max(99, chairError)),
  specialty: z.string().trim().max(60, "Keahlian maksimal 60 karakter."),
  commission: z.string().trim().regex(/^\d+$/, commissionError).transform(Number).pipe(z.int().min(0, commissionError).max(100, commissionError)),
});

export async function saveBarberAction(id: string | null, form: FormData): Promise<EditState> {
  const locked = demoLocked();
  if (locked) return locked;
  const parsed = Barber.safeParse(Object.fromEntries(form));
  if (!parsed.success) return fieldErrors(parsed.error);
  const { name, chair, commission } = parsed.data;
  const specialty = parsed.data.specialty || null;

  const result = await attemptAsStaff((q) =>
    id
      ? // Kapster yang diaktifkan lagi mulai dari Pulang, sampai ia sendiri siap.
        q(
          `update public.barbers set name = $2, chair_no = $3, specialty = $4, is_active = $5, commission_pct = $6,
                  status = case when $5 then status else 'off' end
            where id = $1 returning id`,
          [id, name, chair, specialty, form.get("active") === "on", commission],
        )
      : q("insert into public.barbers (name, chair_no, specialty, commission_pct) values ($1, $2, $3, $4) returning id", [
          name,
          chair,
          specialty,
          commission,
        ]),
  );

  if (result.error?.message === "BARBER_HOLDING") {
    return { formError: `${name} masih memegang nomor ${result.error.detail}. Selesaikan dulu.` };
  }
  if (result.error?.code === "23505") {
    const holder = await attemptAsStaff((q) =>
      q<{ name: string }>("select name from public.barbers where chair_no = $1 and is_active", [chair]),
    );
    return { fieldErrors: { chair: `Kursi ${chair} sudah dipakai ${holder.data?.[0]?.name ?? "kapster lain"}.` } };
  }
  return finish(result);
}
