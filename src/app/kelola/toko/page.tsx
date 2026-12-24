import type { Metadata } from "next";
import { requireStaff } from "@/lib/auth";
import { createServerClient } from "@/lib/supabase/server";
import { OpenSwitch, ShopForm } from "./shop-form";

export const metadata: Metadata = { title: "Toko" };

export default async function Page() {
  await requireStaff(["owner"]);
  const { data, error } = await (await createServerClient()).from("shop_settings").select("*").single();
  if (error) throw new Error(error.message);
  return (
    <>
      <h1 className="text-2xl font-semibold">Toko</h1>
      <OpenSwitch isOpen={data.is_open} />
      <ShopForm
        saved={{
          name: data.name,
          address: data.address,
          open: data.open_time.slice(0, 5),
          close: data.close_time.slice(0, 5),
          maxWaiting: String(data.max_waiting),
          grace: String(data.grace_minutes),
        }}
      />
    </>
  );
}
