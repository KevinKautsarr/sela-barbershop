"use server";

import { z } from "zod";
import { getStaff } from "@/lib/auth";
import { queueErrorMessage, toQueueError } from "@/lib/queue/errors";
import type { ActionResult, BarberStatus, FormState } from "@/lib/queue/types";
import { createAdminClient } from "@/lib/supabase/admin";
import { createServerClient } from "@/lib/supabase/server";

/** Izin diperiksa oleh fungsi SQL berdasarkan sesi staf. */
async function run(fn: string, args: Record<string, string>): Promise<ActionResult> {
  const { error } = await (await createServerClient()).rpc(fn, args);
  if (!error) return { ok: true };
  const code = error.code === "42501" ? "NOT_STAFF" : toQueueError(error);
  if (code === "UNKNOWN") console.error(fn, error);
  if (code === "ALREADY_QUEUED") return { ok: false, message: "Pelanggan ini sudah punya nomor lain yang aktif." };
  return { ok: false, message: queueErrorMessage(code) };
}

export async function callNextAction(barberId: string) {
  return run("call_next", { p_barber_id: barberId });
}

export type TicketAction = "start" | "finish" | "skip" | "return" | "requeue" | "release" | "cancel";
export async function transitionAction(ticketId: string, action: TicketAction) {
  return run("transition_ticket", { p_ticket_id: ticketId, p_action: action });
}

export async function setStatusAction(barberId: string, status: BarberStatus) {
  return run("set_barber_status", { p_barber_id: barberId, p_status: status });
}

export type WalkInState = FormState & { added?: { number: number; name: string } };

export async function addWalkInAction(_previous: WalkInState, form: FormData): Promise<WalkInState> {
  // take_ticket hanya untuk server, jadi peran staf harus diperiksa di sini.
  if (!(await getStaff())) return { formError: queueErrorMessage("NOT_STAFF") };
  const service = z.uuid().safeParse(form.get("service"));
  if (!service.success) return { fieldErrors: { service: "Pilih layanan dulu." } };
  const barber = z.uuid().safeParse(form.get("barber"));
  // Dibuat sekali per form, supaya kirim ulang dikenali seperti HP pelanggan.
  const key = z.uuid().safeParse(form.get("key"));
  if (!key.success) return { formError: queueErrorMessage("UNKNOWN") };
  const db = createAdminClient();

  const { data, error } = await db.rpc("take_ticket", {
    p_name: String(form.get("name") ?? ""),
    p_service_id: service.data,
    p_barber_id: barber.data ?? null,
    p_device_id: key.data,
    p_source: "staff",
    p_phone: null,
    p_note: null,
  });
  if (error) {
    const code = toQueueError(error);
    if (code === "ALREADY_QUEUED") {
      const { data: first } = await db
        .from("tickets")
        .select("number, customer_name")
        .eq("device_id", key.data)
        .maybeSingle<{ number: number; customer_name: string }>();
      if (first) return { added: { number: first.number, name: first.customer_name } };
    }
    const message = queueErrorMessage(code);
    if (code === "INVALID_NAME") return { fieldErrors: { name: "Isi nama, maksimal 40 karakter." } };
    if (code === "BARBER_UNAVAILABLE") return { fieldErrors: { barber: message } };
    if (code === "UNKNOWN") console.error("take_ticket", error);
    return { formError: message };
  }
  return { added: { number: data[0].number, name: data[0].customer_name } };
}
