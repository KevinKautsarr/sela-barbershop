"use server";

import { z } from "zod";
import { parseIdr } from "@/lib/format";
import { createServerClient } from "@/lib/supabase/server";
import { fieldErrors, finish } from "../save";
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
  const parsed = Service.safeParse(Object.fromEntries(form));
  if (!parsed.success) return fieldErrors(parsed.error);
  const row = { name: parsed.data.name, duration_min: parsed.data.duration, price_idr: parsed.data.price };
  const services = (await createServerClient()).from("services");

  if (id) {
    return finish(await services.update({ ...row, is_active: form.get("active") === "on" }).eq("id", id).select("id"));
  }
  const last = await services.select("sort").order("sort", { ascending: false }).limit(1).maybeSingle<{ sort: number }>();
  return finish(await services.insert({ ...row, sort: (last.data?.sort ?? 0) + 1 }).select("id"));
}
