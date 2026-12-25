import "server-only";
import { cookies } from "next/headers";
import { z } from "zod";
import { query } from "@/lib/db";
import { DEVICE_COOKIE } from "./device-cookie";

/** Dipasang oleh proxy.ts saat /antre dibuka; null jika cookie diblokir. */
export async function getDeviceId(): Promise<string | null> {
  const value = (await cookies()).get(DEVICE_COOKIE)?.value;
  return z.uuid().safeParse(value).data ?? null;
}

export async function getActiveTicketToken(deviceId: string): Promise<string | null> {
  const [ticket] = await query<{ token: string }>(
    `select token from public.tickets
      where device_id = $1 and service_date = public.shop_today() and status in ('waiting', 'called', 'serving')`,
    [deviceId],
  );
  return ticket?.token ?? null;
}
