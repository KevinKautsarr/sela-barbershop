import Link from "next/link";
import type { ReactNode } from "react";
import { logoutAction } from "@/app/masuk/actions";

export function StaffLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className="inline-flex min-h-12 items-center underline-offset-4 hover:underline">
      {children}
    </Link>
  );
}

export function StaffHeader({ badge, children }: { badge?: ReactNode; children?: ReactNode }) {
  return (
    <header className="di-hijau flex flex-wrap items-center gap-x-5 gap-y-1 bg-lapangan px-5 py-2 text-garis print:hidden">
      <span className="angka text-xl">Sela</span>
      {badge}
      <div className="ml-auto flex flex-wrap items-center gap-x-5 font-semibold">
        {children}
        <form action={logoutAction}>
          <button type="submit" className="min-h-12 underline-offset-4 hover:underline">
            Keluar
          </button>
        </form>
      </div>
    </header>
  );
}
