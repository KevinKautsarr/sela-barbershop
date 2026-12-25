import type { Metadata } from "next";
import { requireStaff } from "@/lib/auth";
import { joinQr, joinUrl } from "@/lib/qr";
import { asStaff } from "@/lib/db";
import { PrintButton } from "./print-button";

export const metadata: Metadata = { title: "Poster QR" };

export default async function Page() {
  const { userId } = await requireStaff(["owner"]);
  const [[shop], qr] = await Promise.all([
    asStaff(userId, (q) => q<{ name: string }>("select name from public.shop_settings where id = 1")),
    joinQr(),
  ]);
  const { hostname, host, pathname } = new URL(joinUrl);

  return (
    <>
      <style>{"@page { size: A4; margin: 0 }"}</style>
      <div className="items-start gap-12 lg:flex print:block">
        <div className="lg:sticky lg:top-7 lg:flex-1 print:hidden">
          <h1 className="text-2xl font-semibold">Poster QR</h1>
          <p className="mt-2 max-w-[65ch] text-redup">
            Cetak di kertas A4, lalu tempel di pintu dan dekat kursi tunggu.
            {hostname === "localhost" && " Alamat ini masih localhost, jadi QR-nya belum bisa dibuka dari HP."}
          </p>
          <PrintButton />
        </div>
        <article className="poster mt-7 grid aspect-210/297 w-full max-w-md shrink-0 grid-rows-[auto_1fr_auto] bg-lapangan text-garis lg:mt-0 print:mt-0 print:h-[296mm] print:w-[210mm] print:max-w-none">
          <header className="border-b-[0.5cqw] border-garis px-[7cqw] py-[6cqw]">
            <p className="angka text-[8cqw] leading-none">{shop.name}</p>
            <p className="mt-[2.5cqw] text-[4.4cqw] leading-tight font-semibold">Potong rambut, tanpa nunggu di tempat.</p>
          </header>
          <div className="grid place-items-center">
            {/* eslint-disable-next-line @next/next/no-img-element -- data URI, tidak perlu dioptimalkan */}
            <img src={qr} alt="QR untuk mengambil nomor" className="w-[54cqw] rounded-[2cqw] bg-garis" />
          </div>
          <footer className="bg-kok px-[7cqw] py-[5cqw] text-tinta">
            <p className="angka text-[6cqw] leading-none">Scan untuk ambil nomor</p>
            <p className="mt-[2cqw] text-[4cqw] font-semibold wrap-anywhere">
              {host}
              {pathname}
            </p>
          </footer>
        </article>
      </div>
    </>
  );
}
