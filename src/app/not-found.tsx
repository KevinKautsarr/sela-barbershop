import type { Metadata } from "next";
import Link from "next/link";
import { buttonClass } from "@/components/button";
import { Court } from "@/components/court";

export const metadata: Metadata = { title: "Tidak ditemukan" };

export default function NotFound() {
  return (
    <main className="grid min-h-dvh">
      <Court>
        <h1 className="angka max-w-[18ch] text-3xl leading-tight">Halaman atau nomor ini tidak ditemukan.</h1>
        <p className="mt-4 max-w-[50ch] text-lg">Tautannya mungkin salah atau terpotong. Kamu bisa mengambil nomor baru.</p>
        <Link href="/antre" className={`${buttonClass({ variant: "kok", size: "lg" })} mt-7 self-start`}>
          Ambil nomor
        </Link>
      </Court>
    </main>
  );
}
