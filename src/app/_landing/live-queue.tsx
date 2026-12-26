"use client";

import Image, { type StaticImageData } from "next/image";
import Link from "next/link";
import { createContext, use, type ReactNode } from "react";
import { buttonClass } from "@/components/button";
import { FlipNumber } from "@/components/flip-number";
import { ChevronIcon } from "@/components/icons";
import { LiveBadge } from "@/components/live-badge";
import { StatusPill } from "@/components/status-pill";
import { formatIdr, formatWait } from "@/lib/format";
import { useLive, type LiveData } from "@/lib/live/use-live";
import { closedLabels, closedMessage, idleLabel, isResting } from "@/lib/queue/closed";
import type { PublicBarber, PublicService, QueueSnapshot } from "@/lib/queue/types";
import fade from "./foto/fade.jpg";
import keriting from "./foto/keriting.jpg";
import klasik from "./foto/klasik.jpg";

/** Contoh potongan menurut keahlian; keahlian lain tampil tanpa foto. */
const cuts: Record<string, { src: StaticImageData; alt: string }> = {
  fade: { src: fade, alt: "Potongan fade dilihat dari belakang" },
  "potongan klasik": { src: klasik, alt: "Potongan klasik belah samping dilihat dari belakang" },
  "rambut keriting": { src: keriting, alt: "Potongan rambut keriting dilihat dari belakang" },
};

type Live = LiveData<QueueSnapshot | null> & {
  /** Nomor yang masih aktif di HP ini. */
  activeToken: string | null;
};
const LiveContext = createContext<Live | null>(null);
const useQueue = () => use(LiveContext)!;
/** Pilihan hanya bisa ditekan jika ujungnya memang nomor baru. */
const useOpen = () => {
  const { data, activeToken } = useQueue();
  return data?.shop.closed === null && !activeToken;
};

/** Satu langganan untuk semua bagian live di landing. `initial` null jika database tidak bisa dihubungi. */
export function LiveQueue({ initial, activeToken, children }: { initial: QueueSnapshot | null; activeToken: string | null; children: ReactNode }) {
  const live = useLive<QueueSnapshot | null>("/api/queue", initial);
  return <LiveContext value={{ ...live, activeToken }}>{children}</LiveContext>;
}

export function QueueBadge() {
  const { data, state } = useQueue();
  return data && <LiveBadge state={state} serverTime={data.serverTime} />;
}

export function WaitingBoard() {
  const { data } = useQueue();
  if (!data) return <p className="text-2xl font-semibold">Belum tersambung</p>;
  return (
    <div>
      <FlipNumber value={data.waitingCount} label="orang menunggu" />
      <p aria-hidden="true" className="mt-4 text-2xl font-semibold">
        orang menunggu
      </p>
      <p className="mt-1 text-lg">
        {data.shop.closed
          ? closedLabels[data.shop.closed]
          : data.anyWait
            ? `Dilayani dalam ${formatWait(data.anyWait).toLowerCase()}`
            : formatWait(null)}
      </p>
    </div>
  );
}

export function JoinButton() {
  const { data, activeToken } = useQueue();
  const closed = data && closedMessage(data.shop);
  if (closed && !activeToken) return <p className="text-lg font-semibold">{closed}</p>;
  return (
    <Link href={activeToken ? `/t/${activeToken}` : "/antre"} className={`${buttonClass({ variant: "kok", size: "lg" })} sm:min-w-64`}>
      {activeToken ? "Lihat nomormu" : "Ambil nomor"}
    </Link>
  );
}

function barberState(barber: PublicBarber, resting: boolean) {
  const { current } = barber;
  if (current) return `${current.status === "called" ? "Memanggil" : "Melayani"} nomor ${current.number}`;
  return idleLabel(barber, resting, "Siap");
}

/** Papan yang sama dengan TV toko: siapa di kursi mana, sekarang. */
export function ChairBoard() {
  const { data } = useQueue();
  if (!data) return null;
  return (
    <ul aria-label="Semua kursi" className="divide-y divide-garis/35 border-t-2 border-garis">
      {data.barbers.map((b) => (
        <li
          key={b.id}
          className="flex min-h-13 flex-wrap items-center gap-x-3 gap-y-1 px-5 py-2 lg:min-h-18 lg:px-10 lg:text-lg"
        >
          <span className="min-w-16">Kursi {b.chairNo}</span>
          <span className="min-w-0 flex-1 truncate font-semibold">{b.name}</span>
          <span className="ml-auto flex items-center gap-x-3">
            {b.current ? (
              <>
                <span className="angka text-2xl leading-none">{b.current.number}</span>
                <span className="flex min-w-28 justify-end">
                  <StatusPill status={b.current.status} />
                </span>
              </>
            ) : (
              idleLabel(b, isResting(data), "Siap")
            )}
          </span>
        </li>
      ))}
    </ul>
  );
}

export function ServiceHint() {
  if (!useOpen()) return null;
  return <p className="mt-3 max-w-[32ch] text-redup">Pilih satu, lalu tinggal isi nama untuk mengambil nomor.</p>;
}

const rowLook = "flex flex-wrap items-center justify-between gap-6 py-5";

/** Selama antrean dibuka, tiap baris membawa pilihannya ke halaman ambil nomor. */
export function ServiceList({ initial }: { initial: PublicService[] }) {
  const { data } = useQueue();
  const open = useOpen();
  return (
    <ul className="divide-y divide-tinta/12 border-y border-tinta/12">
      {(data?.services ?? initial).map((s) => {
        const content = (
          <>
            <span className="min-w-0 flex-1 basis-32">
              <span className="block text-xl font-semibold wrap-anywhere">{s.name}</span>
              <span className="text-redup">{s.durationMin} menit</span>
            </span>
            <span className="ml-auto flex items-center gap-4 text-xl font-semibold tabular-nums">
              {formatIdr(s.priceIdr)}
              {open && (
                <span className="text-lapangan transition-transform duration-180 group-hover:translate-x-1">
                  <ChevronIcon />
                </span>
              )}
            </span>
          </>
        );
        return (
          <li key={s.id}>
            {open ? (
              <Link
                href={`/antre?layanan=${s.id}`}
                className={`${rowLook} group -mx-3 rounded-kontrol px-3 transition-colors duration-180 hover:bg-garis`}
              >
                {content}
              </Link>
            ) : (
              <div className={rowLook}>{content}</div>
            )}
          </li>
        );
      })}
    </ul>
  );
}

export function BarberList({ initial }: { initial: PublicBarber[] }) {
  const { data } = useQueue();
  const open = useOpen();
  return (
    <ul className="mt-7 divide-y-2 divide-lapangan border-2 border-lapangan bg-garis md:grid md:auto-cols-fr md:grid-flow-col md:divide-x-2 md:divide-y-0">
      {(data?.barbers ?? initial).map((b) => (
        <li key={b.id} className="flex min-w-0 flex-wrap md:flex-col md:flex-nowrap">
          <CutPhoto specialty={b.specialty} />
          <div className="flex min-w-[min(11rem,100%)] flex-1 flex-col justify-between gap-6 p-4 md:p-6">
            <div className="flex flex-wrap items-baseline justify-between gap-x-4">
              <span>Kursi {b.chairNo}</span>
              <span className="text-right font-semibold">{barberState(b, data ? isResting(data) : false)}</span>
            </div>
            <div>
              <h3 className="angka text-3xl leading-none wrap-anywhere">{b.name}</h3>
              {b.specialty && <p className="mt-2 text-lg text-redup">{b.specialty}</p>}
              {open && b.status === "available" && (
                <div className="mt-5 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
                  <Link href={`/antre?kapster=${b.id}`} className={buttonClass({ variant: "garis" })}>
                    Pilih {b.name}
                  </Link>
                  <span className="text-sm text-redup tabular-nums">{formatWait(b.wait)}</span>
                </div>
              )}
            </div>
          </div>
        </li>
      ))}
    </ul>
  );
}

function CutPhoto({ specialty }: { specialty: string | null }) {
  const cut = specialty ? cuts[specialty.toLowerCase()] : undefined;
  if (!cut) return null;
  return (
    <Image
      src={cut.src}
      alt={cut.alt}
      sizes="(min-width: 72rem) 22rem, (min-width: 48rem) 32vw, 35vw"
      placeholder="blur"
      className="w-[34%] shrink-0 object-cover object-[50%_35%] md:h-[min(28rem,38vw)] md:w-full"
    />
  );
}
