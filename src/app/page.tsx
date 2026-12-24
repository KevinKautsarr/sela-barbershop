import type { Metadata } from "next";
import { connection } from "next/server";
import { formatIdr } from "@/lib/format";
import { getQueueSnapshot } from "@/lib/queue/snapshot";
import type { QueueSnapshot } from "@/lib/queue/types";
import { BarberList, JoinButton, LiveQueue, QueueBadge, WaitingBoard } from "./_landing/live-queue";

export const metadata: Metadata = { title: { absolute: "Sela Barbershop: potong rambut, tanpa nunggu di tempat" } };

export default async function Page() {
  await connection();
  const snapshot = await getQueueSnapshot().catch((error: unknown) => {
    console.error("landing", error);
    return null;
  });

  return (
    <LiveQueue initial={snapshot}>
      <Hero />
      <main>
        {snapshot && <Services services={snapshot.services} />}
        {snapshot && (
          <section aria-labelledby="kapster" className="mx-auto max-w-6xl px-5 pb-16 lg:px-10 lg:pb-28">
            <h2 id="kapster" className="angka text-3xl leading-tight">
              Kapster
            </h2>
            <BarberList initial={snapshot.barbers} />
          </section>
        )}
        <Steps />
        <Visit shop={snapshot?.shop} />
      </main>
      <footer className="bg-lapangan-tua text-garis">
        <p className="mx-auto max-w-6xl px-5 pb-8 text-sm lg:px-10">
          Sela adalah barbershop fiktif untuk portofolio. Harga, nama, dan alamat adalah contoh.
        </p>
      </footer>
    </LiveQueue>
  );
}

function Hero() {
  return (
    <div className="di-hijau flex min-h-svh flex-col bg-lapangan text-garis">
      <header className="flex min-h-14 items-center justify-between gap-4 border-b-2 border-garis px-5 py-2 lg:px-10">
        <span className="angka text-xl">Sela</span>
        <QueueBadge />
      </header>
      {/* Garis tengah lapangan: janji di satu sisi, skor di sisi lain. */}
      <div className="grid flex-1 lg:grid-cols-[1.35fr_1fr]">
        <div className="flex flex-col justify-center gap-7 px-5 pt-8 pb-7 lg:gap-10 lg:border-r-2 lg:border-garis lg:px-10 lg:py-12">
          <h1 className="angka max-w-[13ch] text-[clamp(2.25rem,6vw,4.5rem)] leading-[1.02] tracking-[-0.02em]">
            Potong rambut, tanpa nunggu di tempat.
          </h1>
          <JoinButton />
        </div>
        <div className="flex flex-col justify-center border-t-2 border-garis px-5 py-7 lg:border-t-0 lg:px-10">
          <WaitingBoard />
        </div>
      </div>
    </div>
  );
}

function Services({ services }: { services: QueueSnapshot["services"] }) {
  return (
    <section
      aria-labelledby="layanan"
      className="mx-auto grid max-w-6xl gap-x-16 gap-y-6 px-5 py-16 lg:grid-cols-[1fr_1.6fr] lg:px-10 lg:py-28"
    >
      <h2 id="layanan" className="angka text-3xl leading-tight">
        Layanan dan harga
      </h2>
      <ul className="divide-y divide-tinta/12 border-y border-tinta/12">
        {services.map((s) => (
          <li key={s.id} className="flex items-baseline justify-between gap-6 py-5">
            <span className="min-w-0">
              <span className="block text-xl font-semibold wrap-anywhere">{s.name}</span>
              <span className="text-redup">{s.durationMin} menit</span>
            </span>
            <span className="text-xl font-semibold tabular-nums">{formatIdr(s.priceIdr)}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

const steps = [
  { title: "Ambil nomor", text: "Scan QR di toko atau buka situs ini. Pilih layanan dan kapster." },
  { title: "Pergi dulu", text: "Ngopi, belanja, atau selesaikan urusan lain. Halaman nomormu menghitung sisa antrean." },
  { title: "Datang saat dekat", text: "Merapat saat giliranmu tinggal sebentar. Nomormu muncul di layar toko." },
];

/** Jeda di tengah sengaja paling lebar: itulah waktu yang dikembalikan ke pelanggan. */
function Steps() {
  return (
    <section aria-labelledby="cara" className="bg-garis">
      <div className="mx-auto max-w-6xl px-5 py-16 lg:px-10 lg:py-28">
        <h2 id="cara" className="angka text-3xl leading-tight">
          Cara antre
        </h2>
        <ol className="mt-9 grid gap-8 md:grid-cols-[1fr_2fr_1fr] md:gap-0">
          {steps.map(({ title, text }, i) => (
            <li key={title} className="relative pl-9 md:border-t-2 md:border-lapangan md:pt-8 md:last:border-transparent md:pr-8 md:pl-0">
              <span
                aria-hidden="true"
                className={`absolute top-1 left-0 size-5 rounded-full border-2 border-lapangan md:-top-[11px] ${i === 1 ? "bg-garis" : "bg-lapangan"}`}
              />
              <h3 className="text-xl font-semibold">{title}</h3>
              <p className="mt-2 max-w-[38ch] text-redup">{text}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

function Visit({ shop }: { shop?: QueueSnapshot["shop"] }) {
  return (
    <section aria-labelledby="lokasi" className="di-hijau bg-lapangan-tua text-garis">
      <div className="mx-auto grid max-w-6xl gap-10 px-5 py-16 lg:items-end lg:grid-cols-[1.6fr_1fr] lg:px-10 lg:py-28">
        <div>
          <h2 id="lokasi" className="text-xl font-semibold">
            Lokasi dan jam buka
          </h2>
          {shop && (
            <>
              <p className="angka mt-4 text-[clamp(2.25rem,7vw,5rem)] leading-none whitespace-nowrap">
                {shop.openTime}–{shop.closeTime}
              </p>
              <p className="mt-5 text-lg">Setiap hari, {shop.address}</p>
            </>
          )}
        </div>
        <div className="grid lg:justify-items-end">
          <JoinButton />
        </div>
      </div>
    </section>
  );
}
