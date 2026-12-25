import type { Metadata } from "next";
import { requireStaff } from "@/lib/auth";
import { asStaff } from "@/lib/db";
import { OpenSwitch, ShopForm } from "./shop-form";

export const metadata: Metadata = { title: "Toko" };

export default async function Page() {
  const { userId } = await requireStaff(["owner"]);
  const [data] = await asStaff(userId, (q) =>
    q<{
      name: string;
      address: string;
      open_time: string;
      close_time: string;
      is_open: boolean;
      max_waiting: number;
      grace_minutes: number;
    }>(
      "select name, address, open_time, close_time, is_open, max_waiting, grace_minutes from public.shop_settings where id = 1",
    ),
  );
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
