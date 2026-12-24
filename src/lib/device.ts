import "server-only";
import { cookies } from "next/headers";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { DEVICE_COOKIE } from "./device-cookie";

/** Dipasang oleh proxy.ts saat /antre dibuka; null jika cookie diblokir. */
export async function getDeviceId(): Promise<string | null> {
  const value = (await cookies()).get(DEVICE_COOKIE)?.value;
  return z.uuid().safeParse(value).data ?? null;
}

export async function getActiveTicketToken(deviceId: string): Promise<string | null> {
  const db = createAdminClient();
  const today = await db.rpc("shop_today");
  if (today.error) throw new Error(today.error.message);
  const { data, error } = await db
    .from("tickets")
    .select("token")
    .eq("device_id", deviceId)
    .eq("service_date", today.data)
    .in("status", ["waiting", "called", "serving"])
    .maybeSingle<{ token: string }>();
  if (error) throw new Error(error.message);
  return data?.token ?? null;
}
