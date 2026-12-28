import type { Metadata } from "next";
import { DemoNote } from "@/components/demo-note";
import { requireStaff } from "@/lib/auth";
import { getRegister, REGISTER_ROLES } from "@/lib/sales/register";
import { RegisterScreen } from "./register";

export const metadata: Metadata = { title: "Kasir", robots: { index: false } };

export default async function Page() {
  const staff = await requireStaff(REGISTER_ROLES);
  return (
    <>
      <DemoNote />
      <RegisterScreen initial={await getRegister(staff.userId)} role={staff.role} />
    </>
  );
}
