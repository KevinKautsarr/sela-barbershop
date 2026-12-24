import { redirect } from "next/navigation";
import { requireStaff } from "@/lib/auth";

export default async function Page() {
  await requireStaff(["owner"]);
  redirect("/kelola/layanan");
}
