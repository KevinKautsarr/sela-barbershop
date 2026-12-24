"use server";

import { z } from "zod";
import { createServerClient } from "@/lib/supabase/server";
import { fieldErrors, finish } from "../save";
import type { EditState } from "../use-editor";

const name = "Isi nama kapster, maksimal 40 karakter.";
const chair = "Isi nomor kursi antara 1 dan 99.";

const Barber = z.object({
  name: z.string().trim().min(1, name).max(40, name),
  chair: z.string().trim().regex(/^\d+$/, chair).transform(Number).pipe(z.int().min(1, chair).max(99, chair)),
  specialty: z.string().trim().max(60, "Keahlian maksimal 60 karakter."),
});

export async function saveBarberAction(id: string | null, form: FormData): Promise<EditState> {
  const parsed = Barber.safeParse(Object.fromEntries(form));
  if (!parsed.success) return fieldErrors(parsed.error);
  const row = { name: parsed.data.name, chair_no: parsed.data.chair, specialty: parsed.data.specialty || null };
  const client = await createServerClient();

  let result;
  if (id) {
    const active = form.get("active") === "on";
    if (!active) {
      const held = await client
        .from("tickets")
        .select("number")
        .eq("barber_id", id)
        .in("status", ["called", "serving"])
        .maybeSingle<{ number: number }>();
      if (held.data) return { formError: `${row.name} masih memegang nomor ${held.data.number}. Selesaikan dulu.` };
    }
    // Kapster yang diaktifkan lagi mulai dari Pulang, sampai ia sendiri siap.
    const change = active ? { ...row, is_active: true } : { ...row, is_active: false, status: "off" };
    result = await client.from("barbers").update(change).eq("id", id).select("id");
  } else {
    result = await client.from("barbers").insert(row).select("id");
  }

  if (result.error?.code === "23505") {
    const holder = await client
      .from("barbers")
      .select("name")
      .eq("chair_no", row.chair_no)
      .eq("is_active", true)
      .maybeSingle<{ name: string }>();
    return { fieldErrors: { chair: `Kursi ${row.chair_no} sudah dipakai ${holder.data?.name ?? "kapster lain"}.` } };
  }
  return finish(result);
}
