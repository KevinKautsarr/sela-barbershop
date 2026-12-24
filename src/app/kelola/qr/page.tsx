import type { Metadata } from "next";
import { requireStaff } from "@/lib/auth";
import { joinQr, joinUrl } from "@/lib/qr";
import { createServerClient } from "@/lib/supabase/server";
import { PrintButton } from "./print-button";

export const metadata: Metadata = { title: "Poster QR" };

export default async function Page() {
  await requireStaff(["owner"]);
  const client = await createServerClient();
  const [{ data, error }, qr] = await Promise.all([client.from("shop_settings").select("name").single(), joinQr()]);
  if (error) throw new Error(error.message);
  const { hostname, host, pathname } = new URL(joinUrl);

  return (
    <>
      <style>{"@page { size: A4; margin: 0 }"}</style>
      <div className="print:hidden">
        <h1 className="text-2xl font-semibold">Poster QR</h1>
        <p className="mt-2 max-w-[65ch] text-redup">
          Cetak di kertas A4, lalu tempel di pintu dan dekat kursi tunggu.
          {hostname === "localhost" && " Alamat ini masih localhost, jadi QR-nya belum bisa dibuka dari HP."}
        </p>
        <PrintButton />
      </div>
      <article className="poster mt-7 grid aspect-210/297 w-full max-w-md grid-rows-[auto_1fr_auto] bg-lapangan text-garis print:mt-0 print:h-[296mm] print:w-[210mm] print:max-w-none">
        <header className="border-b-[0.5cqw] border-garis px-[7cqw] py-[6cqw]">
          <p className="angka text-[8cqw] leading-none">{data.name}</p>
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
    </>
  );
}
