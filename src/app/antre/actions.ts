"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { getActiveTicketToken, getDeviceId } from "@/lib/device";
import { query } from "@/lib/db";
import { isDemo } from "@/lib/demo/mode";
import { normalizePhone } from "@/lib/phone";
import { queueErrorMessage, toQueueError } from "@/lib/queue/errors";
import type { FormState, JoinState } from "@/lib/queue/types";
import { takeTicket } from "@/lib/queue/take-ticket";

const text = (value: FormDataEntryValue | null) => (typeof value === "string" ? value.trim() : "");

async function isStaffed(): Promise<boolean> {
  const [row] = await query<{ staffed: boolean }>(
    "select exists (select 1 from public.barbers where is_active and status <> 'off') as staffed",
  );
  return row.staffed;
}

export async function takeTicketAction(_previous: JoinState, form: FormData): Promise<JoinState> {
  const values = {
    service: text(form.get("service")),
    barber: text(form.get("barber")),
    name: text(form.get("name")),
    // Isi demo terlihat pengunjung lain, jadi kontak tidak diterima walau dikirim langsung.
    phone: isDemo ? "" : text(form.get("phone")),
    note: isDemo ? "" : text(form.get("note")),
  };
  const name = values.name.replace(/\s+/g, " ");
  const { phone: phoneInput, note } = values;
  const service = z.uuid().safeParse(values.service);
  // "" berarti siapa saja. Tidak terkirim sama sekali berarti pilihannya baru saja nonaktif.
  const barber = z.uuid().nullable().safeParse(form.has("barber") ? values.barber || null : undefined);
  const phone = phoneInput ? normalizePhone(phoneInput) : null;

  const fieldErrors: NonNullable<FormState["fieldErrors"]> = {};
  // Spread menghitung emoji sebagai satu karakter, sama seperti database.
  if (name === "" || [...name].length > 40) fieldErrors.name = queueErrorMessage("INVALID_NAME");
  if (phoneInput && !phone) fieldErrors.phone = "Nomor WhatsApp belum benar. Contoh: 0812 3456 7890.";
  if ([...note].length > 200) fieldErrors.note = "Catatan maksimal 200 karakter.";
  if (!service.success) fieldErrors.service = "Pilih layanan dulu.";
  if (!barber.success) fieldErrors.barber = queueErrorMessage("BARBER_UNAVAILABLE");
  if (Object.keys(fieldErrors).length > 0) return { fieldErrors, values };

  const deviceId = await getDeviceId();
  // Kiriman ulang tetap harus sampai ke nomornya sendiri walau semua kapster baru saja pulang.
  if (!(await isStaffed()) && !(deviceId && (await getActiveTicketToken(deviceId)))) {
    return { formError: queueErrorMessage("UNSTAFFED"), values };
  }
  const { data, error } = await takeTicket({
    name,
    serviceId: service.data!,
    barberId: barber.data!,
    deviceId,
    source: "qr",
    phone,
    note: note || null,
  });

  let token: string | null = data?.token ?? null;
  if (error) {
    const code = toQueueError(error);
    if (code === "UNKNOWN") console.error("take_ticket", error);
    // Kiriman pertama sudah berhasil tetapi jawabannya tidak sampai.
    if (code === "ALREADY_QUEUED" && deviceId) token = await getActiveTicketToken(deviceId);
    if (!token) {
      const message = queueErrorMessage(code);
      if (code === "INVALID_NAME") return { fieldErrors: { name: message }, values };
      if (code === "BARBER_UNAVAILABLE") return { fieldErrors: { barber: message }, values };
      if (code === "SERVICE_UNAVAILABLE") return { fieldErrors: { service: message }, values };
      return { formError: message, values };
    }
  }
  redirect(`/t/${token}`);
}
