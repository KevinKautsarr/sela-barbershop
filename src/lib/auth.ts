import "server-only";
import { notFound, redirect } from "next/navigation";
import { cache } from "react";
import { createServerClient } from "@/lib/supabase/server";

export type StaffRole = "owner" | "cashier" | "barber";
export type Staff = { userId: string; role: StaffRole; barberId: string | null };

/** Diverifikasi ke server Auth, bukan sekadar membaca cookie. */
export const getStaff = cache(async (): Promise<Staff | null> => {
  const client = await createServerClient();
  const { data } = await client.auth.getUser();
  if (!data.user) return null;
  const { data: row, error } = await client
    .from("staff")
    .select("role, barber_id")
    .eq("user_id", data.user.id)
    .maybeSingle<{ role: StaffRole; barber_id: string | null }>();
  if (error) throw new Error(error.message);
  return row && { userId: data.user.id, role: row.role, barberId: row.barber_id };
});

export async function requireStaff(roles?: StaffRole[]): Promise<Staff> {
  const staff = await getStaff();
  if (!staff) redirect("/masuk");
  if (roles && !roles.includes(staff.role)) notFound();
  return staff;
}
