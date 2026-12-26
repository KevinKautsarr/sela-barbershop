"use server";

import { z } from "zod";
import { attemptAsStaff, getStaff } from "@/lib/auth";
import { query } from "@/lib/db";
import { queueErrorMessage, toQueueError } from "@/lib/queue/errors";
import type { ActionResult, BarberStatus, FormState } from "@/lib/queue/types";
import { takeTicket } from "@/lib/queue/take-ticket";

/** Izin diperiksa oleh fungsi SQL berdasarkan sesi staf. */
async function run(sql: string, values: string[]): Promise<ActionResult> {
  const { error } = await attemptAsStaff((q) => q(sql, values));
  if (!error) return { ok: true };
  const code = error.code === "42501" ? "NOT_STAFF" : toQueueError(error);
  if (code === "UNKNOWN") console.error(sql, error);
  if (code === "ALREADY_QUEUED") return { ok: false, message: "Pelanggan ini sudah punya nomor lain yang aktif." };
  return { ok: false, message: queueErrorMessage(code) };
}

export async function callNextAction(barberId: string) {
  return run("select id from public.call_next($1)", [barberId]);
}

export type TicketAction = "start" | "finish" | "reopen" | "skip" | "return" | "requeue" | "release" | "cancel";
export async function transitionAction(ticketId: string, action: TicketAction) {
  return run("select id from public.transition_ticket($1, $2)", [ticketId, action]);
}

export async function setStatusAction(barberId: string, status: BarberStatus) {
  return run("select id from public.set_barber_status($1, $2)", [barberId, status]);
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

  const { data, error } = await takeTicket({
    name: String(form.get("name") ?? ""),
    serviceId: service.data,
    barberId: barber.data ?? null,
    deviceId: key.data,
    source: "staff",
  });
  if (error) {
    const code = toQueueError(error);
    if (code === "ALREADY_QUEUED") {
      const [first] = await query<{ number: number; customer_name: string }>(
        "select number, customer_name from public.tickets where device_id = $1 order by created_at desc limit 1",
        [key.data],
      );
      if (first) return { added: { number: first.number, name: first.customer_name } };
    }
    const message = queueErrorMessage(code);
    if (code === "INVALID_NAME") return { fieldErrors: { name: "Isi nama, maksimal 40 karakter." } };
    if (code === "BARBER_UNAVAILABLE") return { fieldErrors: { barber: message } };
    if (code === "UNKNOWN") console.error("take_ticket", error);
    return { formError: message };
  }
  return { added: { number: data.number, name: data.customer_name } };
}
