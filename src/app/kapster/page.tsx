import type { Metadata } from "next";
import { DemoNote } from "@/components/demo-note";
import { requireStaff } from "@/lib/auth";
import { getStaffQueue } from "@/lib/queue/staff-queue";
import { Panel } from "./panel";

export const metadata: Metadata = { title: "Panel kapster", robots: { index: false } };

export default async function Page() {
  const staff = await requireStaff();
  return (
    <>
      <DemoNote />
      <Panel initial={await getStaffQueue(staff.userId)} ownBarberId={staff.barberId} role={staff.role} />
    </>
  );
}
