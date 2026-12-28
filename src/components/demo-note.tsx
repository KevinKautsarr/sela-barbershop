import "server-only";
import Link from "next/link";
import { isDemo } from "@/lib/demo/mode";

/** Hanya di halaman dinamis: halaman statis memakai nilai saat build. */
export function DemoNote({ entrance = false }: { entrance?: boolean }) {
  if (!isDemo) return null;
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-6 bg-kok px-5 py-2 text-sm font-semibold text-tinta lg:px-10 print:hidden">
      <p>Demo: semua data contoh dan bisa diisi ulang setelah satu jam. Jangan isi data asli.</p>
      {entrance && (
        <Link href="/masuk" className="inline-flex min-h-12 items-center underline decoration-2 underline-offset-4">
          Coba sisi staf
        </Link>
      )}
    </div>
  );
}
