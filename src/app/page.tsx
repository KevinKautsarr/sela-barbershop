import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { connection } from "next/server";
import { DemoNote } from "@/components/demo-note";
import { demoEntrance } from "@/lib/demo/mode";
import { formatDate } from "@/lib/format";
import { getActiveTicketToken, getDeviceId } from "@/lib/device";
import { getPublicReviews, type PublicReview } from "@/lib/reviews";
import { getQueueSnapshot } from "@/lib/queue/snapshot";
import type { QueueSnapshot } from "@/lib/queue/types";
import { BarberList, ChairBoard, JoinButton, LiveQueue, QueueBadge, ServiceHint, ServiceList, WaitingBoard } from "./_landing/live-queue";
import toko from "./_landing/foto/toko.jpg";

export const metadata: Metadata = { title: { absolute: "Sela Barbershop: potong rambut, tanpa nunggu di tempat" } };

export default async function Page() {
  await connection();
  const deviceId = await getDeviceId();
  const [snapshot, activeToken, reviews] = await Promise.all([
    getQueueSnapshot().catch((error: unknown) => {
      console.error("landing", error);
      return null;
    }),
    deviceId ? getActiveTicketToken(deviceId).catch(() => null) : null,
    getPublicReviews(3).catch(() => []),
  ]);

  return (
    <LiveQueue initial={snapshot} activeToken={activeToken}>
      <DemoNote />
      <Hero shop={snapshot?.shop} />
      <main>
        <Image
          src={toko}
          alt="Tiga kursi cukur berjajar di depan dinding hijau bergaris putih"
          sizes="100vw"
          placeholder="blur"
          className="aspect-3/2 w-full object-cover object-[50%_70%] md:aspect-21/9"
        />
        {snapshot && <Services initial={snapshot.services} />}
        {snapshot && (
          <section aria-labelledby="kapster" className="mx-auto max-w-6xl px-5 pb-16 lg:px-10 lg:pb-28">
            <h2 id="kapster" className="angka scroll-mt-8 text-3xl leading-tight">
              Kapster
            </h2>
            <p className="mt-3 max-w-[48ch] text-redup">Pilih yang keahliannya cocok dengan rambutmu. Foto hanya ilustrasi gaya potongan.</p>
            <BarberList initial={snapshot.barbers} />
          </section>
        )}
        {reviews.length > 0 && <Reviews reviews={reviews} />}
        <Steps />
        <Visit shop={snapshot?.shop} />
      </main>
      <footer className="bg-lapangan-tua text-garis">
        <div className="di-hijau mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-8 gap-y-2 px-5 pb-8 text-sm lg:px-10">
          <p>Sela adalah barbershop fiktif untuk portofolio. Harga, nama, dan alamat adalah contoh, dan fotonya ilustrasi buatan AI.</p>
          <div className="flex flex-wrap gap-x-6 font-semibold underline underline-offset-4">
            {demoEntrance && (
              <a href={demoEntrance} className="inline-flex min-h-12 items-center">
                Coba demo staf
              </a>
            )}
            <Link href="/masuk" className="inline-flex min-h-12 items-center">
              Masuk staf
            </Link>
          </div>
        </div>
      </footer>
    </LiveQueue>
  );
}

const sections = [
  { href: "#layanan", label: "Layanan" },
  { href: "#kapster", label: "Kapster" },
  { href: "#lokasi", label: "Lokasi" },
];

function Hero({ shop }: { shop?: QueueSnapshot["shop"] }) {
  return (
    <div className="di-hijau flex min-h-svh flex-col bg-lapangan text-garis">
      <header className="flex min-h-14 flex-wrap items-center gap-x-8 gap-y-1 border-b-2 border-garis px-5 py-2 lg:px-10">
        <span className="angka text-xl">Sela</span>
        {shop && (
          <nav aria-label="Bagian halaman" className="hidden gap-6 font-semibold md:flex">
            {sections.map(({ href, label }) => (
              <a key={href} href={href} className="inline-flex min-h-12 items-center underline-offset-4 hover:underline">
                {label}
              </a>
            ))}
          </nav>
        )}
        <span className="ml-auto">
          <QueueBadge />
        </span>
      </header>
      {/* Garis tengah lapangan: janji di satu sisi, papan skor yang sama dengan TV toko di sisi lain. */}
      <div className="grid flex-1 grid-cols-1 grid-rows-[1fr_auto] lg:grid-cols-[1.45fr_1fr] lg:grid-rows-none">
        <div className="flex flex-col justify-between gap-8 px-5 py-7 lg:border-r-2 lg:border-garis lg:px-10 lg:py-10">
          {shop && (
            <p className="text-lg font-semibold">
              Buka setiap hari {shop.openTime}–{shop.closeTime}
              <span className="block font-normal">{shop.address}</span>
            </p>
          )}
          <div className="grid grid-cols-1 gap-7 sm:justify-items-start lg:gap-10">
            <h1 className="angka max-w-[13ch] text-[min(2.25rem,15vw)] sm:text-[9vw] lg:text-[clamp(3.25rem,5.6vw,5.75rem)] leading-[0.98] tracking-[-0.02em]">
              Potong rambut, tanpa nunggu di tempat.
            </h1>
            <JoinButton />
          </div>
        </div>
        <div className="flex flex-col border-t-2 border-garis lg:border-t-0">
          <div className="flex flex-1 flex-col justify-center px-5 py-6 lg:px-10">
            <WaitingBoard />
          </div>
          <ChairBoard />
        </div>
      </div>
    </div>
  );
}

function Services({ initial }: { initial: QueueSnapshot["services"] }) {
  return (
    <section
      aria-labelledby="layanan"
      className="mx-auto grid max-w-6xl grid-cols-1 gap-x-16 gap-y-6 px-5 py-16 lg:grid-cols-[1fr_1.6fr] lg:px-10 lg:py-28"
    >
      <div>
        <h2 id="layanan" className="angka scroll-mt-8 text-3xl leading-tight">
          Layanan dan harga
        </h2>
        <ServiceHint />
      </div>
      <ServiceList initial={initial} />
    </section>
  );
}

function Reviews({ reviews }: { reviews: PublicReview[] }) {
  return (
    <section aria-labelledby="ulasan" className="mx-auto max-w-6xl px-5 pb-16 lg:px-10 lg:pb-28">
      <h2 id="ulasan" className="angka text-3xl leading-tight">
        Kata pelanggan
      </h2>
      <ul className="mt-7 divide-y divide-tinta/12 border-y border-tinta/12">
        {reviews.map((r, i) => (
          <li key={i} className="grid grid-cols-1 gap-x-10 gap-y-1 py-5 md:grid-cols-[1fr_16rem]">
            <p className="max-w-[60ch] text-lg wrap-anywhere">{r.comment}</p>
            <p className="text-redup md:text-right">
              {r.rating} dari 5 untuk {r.barberName}
              <span className="block text-sm">{formatDate(r.date)}</span>
            </p>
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
        <ol className="mt-9 grid grid-cols-1 md:grid-cols-[1fr_2fr_1fr]">
          {steps.map(({ title, text }, i) => (
            <li key={title} className={`relative pb-8 pl-9 before:absolute before:top-1 before:bottom-0 before:left-[9px] before:w-0.5 before:translate-y-1 before:bg-lapangan last:pb-0 last:before:hidden md:border-t-2 md:border-lapangan md:pt-8 md:pr-8 md:pb-0 md:pl-0 md:before:hidden md:last:border-transparent ${i === 1 ? "pb-24" : ""}`}>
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
      <div className="mx-auto grid max-w-6xl grid-cols-1 gap-10 px-5 py-16 lg:items-end lg:grid-cols-[1.6fr_1fr] lg:px-10 lg:py-28">
        <div>
          <h2 id="lokasi" className="scroll-mt-8 text-xl font-semibold">
            Lokasi dan jam buka
          </h2>
          {shop && (
            <>
              <p className="angka mt-4 text-[min(5rem,max(2.25rem,7vw),11vw)] leading-none whitespace-nowrap">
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
