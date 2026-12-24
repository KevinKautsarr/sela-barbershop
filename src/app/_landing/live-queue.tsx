"use client";

import Link from "next/link";
import { createContext, use, type ReactNode } from "react";
import { buttonClass } from "@/components/button";
import { FlipNumber } from "@/components/flip-number";
import { LiveBadge } from "@/components/live-badge";
import { formatWait } from "@/lib/format";
import { useLive, type LiveData } from "@/lib/live/use-live";
import type { PublicBarber, QueueSnapshot } from "@/lib/queue/types";

type Live = LiveData<QueueSnapshot | null>;
const LiveContext = createContext<Live | null>(null);
const useQueue = () => use(LiveContext)!;

/** Satu langganan untuk semua bagian live di landing. `initial` null jika database tidak bisa dihubungi. */
export function LiveQueue({ initial, children }: { initial: QueueSnapshot | null; children: ReactNode }) {
  const live = useLive<QueueSnapshot | null>("/api/queue", initial);
  return <LiveContext value={live}>{children}</LiveContext>;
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
        {data.anyWait ? `Dilayani dalam ${formatWait(data.anyWait).toLowerCase()}` : formatWait(null)}
      </p>
    </div>
  );
}

export function JoinButton() {
  const { data } = useQueue();
  if (data?.shop.closed === "closed") {
    return <p className="text-lg font-semibold">Antrean sedang tutup. Buka lagi pukul {data.shop.openTime}.</p>;
  }
  if (data?.shop.closed === "full") {
    return <p className="text-lg font-semibold">Antrean penuh untuk saat ini. Coba lagi sebentar lagi.</p>;
  }
  return (
    <Link href="/antre" className={`${buttonClass({ variant: "kok", size: "lg" })} lg:min-w-64 lg:justify-self-start lg:self-start`}>
      Ambil nomor
    </Link>
  );
}

function barberState({ status, current }: PublicBarber) {
  if (current) return `${current.status === "called" ? "Memanggil" : "Melayani"} nomor ${current.number}`;
  return { available: "Siap", break: "Istirahat", off: "Tidak bertugas" }[status];
}

export function BarberList({ initial }: { initial: PublicBarber[] }) {
  const barbers = useQueue().data?.barbers ?? initial;
  return (
    <ul className="mt-7 divide-y-2 divide-lapangan border-2 border-lapangan bg-garis md:grid md:auto-cols-fr md:grid-flow-col md:divide-x-2 md:divide-y-0">
      {barbers.map((b) => (
        <li key={b.id} className="flex min-w-0 flex-col gap-6 p-5 md:min-h-64 md:justify-between md:p-7">
          <div className="flex items-baseline justify-between gap-4">
            <span>Kursi {b.chairNo}</span>
            <span className="text-right font-semibold">{barberState(b)}</span>
          </div>
          <div>
            <h3 className="angka text-3xl leading-none wrap-anywhere">{b.name}</h3>
            {b.specialty && <p className="mt-2 text-lg text-redup">{b.specialty}</p>}
          </div>
        </li>
      ))}
    </ul>
  );
}
