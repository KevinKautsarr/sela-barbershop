import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Court, CourtPage } from "@/components/court";
import { DemoNote } from "@/components/demo-note";
import { getStaff } from "@/lib/auth";
import { demoEntrance, isDemo } from "@/lib/demo/mode";
import { DemoLogin } from "./demo-login";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Masuk staf", robots: { index: false } };

export default async function Page() {
  if (await getStaff()) redirect("/kapster");
  return (
    <>
      <DemoNote />
      <CourtPage
        court={
          <Court>
            <p className="angka text-3xl leading-tight">Ruang staf</p>
            <p className="mt-3 max-w-[40ch] text-lg">Untuk kapster, kasir, dan pemilik.</p>
          </Court>
        }
      >
        <main className="py-7">
          <h1 className="text-2xl font-semibold">{isDemo ? "Pilih peran untuk dicoba" : "Masuk"}</h1>
          {isDemo ? <DemoLogin /> : <LoginForm />}
          {demoEntrance && (
            <p className="mt-6 flex flex-wrap items-center gap-x-2">
              Hanya ingin melihat-lihat?
              <a href={demoEntrance} className="inline-flex min-h-12 items-center font-semibold text-lapangan underline decoration-2 underline-offset-4 hover:text-lapangan-tua">
                Buka demo
              </a>
            </p>
          )}
        </main>
      </CourtPage>
    </>
  );
}
