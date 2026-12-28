import type { Metadata } from "next";
import { DemoNote } from "@/components/demo-note";
import { StaffHeader, StaffLink } from "@/components/staff-header";
import { requireStaff } from "@/lib/auth";
import { Tabs } from "./tabs";

export const metadata: Metadata = {
  title: { default: "Kelola", template: "%s · Sela" },
  robots: { index: false },
};

export default async function Layout({ children }: LayoutProps<"/kelola">) {
  await requireStaff(["owner"]);
  return (
    <>
      <DemoNote />
      <StaffHeader>
        <StaffLink href="/kasir">Kasir</StaffLink>
        <StaffLink href="/kapster">Panel kapster</StaffLink>
      </StaffHeader>
      <Tabs />
      <main className="mx-auto w-full max-w-5xl px-5 py-7 print:max-w-none print:p-0">{children}</main>
    </>
  );
}
