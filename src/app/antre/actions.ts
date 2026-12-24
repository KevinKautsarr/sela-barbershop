"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { getActiveTicketToken, getDeviceId } from "@/lib/device";
import { normalizePhone } from "@/lib/phone";
import { queueErrorMessage, toQueueError } from "@/lib/queue/errors";
import type { FormState } from "@/lib/queue/types";
import { createAdminClient } from "@/lib/supabase/admin";

const text = (value: FormDataEntryValue | null) => (typeof value === "string" ? value.trim() : "");

export async function takeTicketAction(_previous: FormState, form: FormData): Promise<FormState> {
  const name = text(form.get("name")).replace(/\s+/g, " ");
  const phoneInput = text(form.get("phone"));
  const note = text(form.get("note"));
  const service = z.uuid().safeParse(form.get("service"));
  const barberInput = text(form.get("barber"));
  const barber = z.uuid().nullable().safeParse(barberInput || null);
  const phone = phoneInput ? normalizePhone(phoneInput) : null;

  const fieldErrors: NonNullable<FormState["fieldErrors"]> = {};
  // Spread menghitung emoji sebagai satu karakter, sama seperti database.
  if (name === "" || [...name].length > 40) fieldErrors.name = queueErrorMessage("INVALID_NAME");
  if (phoneInput && !phone) fieldErrors.phone = "Nomor WhatsApp belum benar. Contoh: 0812 3456 7890.";
  if ([...note].length > 200) fieldErrors.note = "Catatan maksimal 200 karakter.";
  if (!service.success) fieldErrors.service = "Pilih layanan dulu.";
  if (!barber.success) fieldErrors.barber = queueErrorMessage("BARBER_UNAVAILABLE");
  if (Object.keys(fieldErrors).length > 0) return { fieldErrors };

  const deviceId = await getDeviceId();
  const { data, error } = await createAdminClient().rpc("take_ticket", {
    p_name: name,
    p_service_id: service.data,
    p_barber_id: barber.data,
    p_device_id: deviceId,
    p_source: "qr",
    p_phone: phone,
    p_note: note || null,
  });

  let token: string | null = data?.[0]?.token ?? null;
  if (error) {
    const code = toQueueError(error);
    if (code === "UNKNOWN") console.error("take_ticket", error);
    // Kiriman pertama sudah berhasil tetapi jawabannya tidak sampai.
    if (code === "ALREADY_QUEUED" && deviceId) token = await getActiveTicketToken(deviceId);
    if (!token) {
      const message = queueErrorMessage(code);
      if (code === "BARBER_UNAVAILABLE") return { fieldErrors: { barber: message } };
      if (code === "SERVICE_UNAVAILABLE") return { fieldErrors: { service: message } };
      return { formError: message };
    }
  }
  redirect(`/t/${token}`);
}
