import "server-only";
import { isDemo } from "@/lib/demo/mode";

/** Hanya di halaman dinamis: halaman statis memakai nilai saat build. */
export function DemoNote() {
  if (!isDemo) return null;
  return (
    <p className="bg-kok px-5 py-2 text-sm font-semibold text-tinta lg:px-10 print:hidden">
      Demo: semua data contoh dan bisa diisi ulang setelah satu jam. Jangan isi data asli.
    </p>
  );
}
