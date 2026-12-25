"use client";

import Link from "next/link";
import { useState } from "react";
import { buttonClass } from "@/components/button";
import { Court, CourtPage } from "@/components/court";
import { FlipNumber } from "@/components/flip-number";
import { LiveBadge } from "@/components/live-badge";
import { formatWait } from "@/lib/format";
import { useLive } from "@/lib/live/use-live";
import type { QueueSnapshot } from "@/lib/queue/types";
import { JoinForm, type Wanted } from "./join-form";

type Props = { initial: QueueSnapshot; activeToken: string | null; wanted: Wanted };

export function JoinQueue({ initial, activeToken, wanted }: Props) {
  const { data, state } = useLive("/api/queue", initial);

  return (
    <CourtPage
      court={
        <Court badge={<LiveBadge state={state} serverTime={data.serverTime} />}>
          <div className="flex items-end gap-4">
            <FlipNumber value={data.waitingCount} label="menunggu" />
            <p className="pb-1 text-xl font-semibold" aria-hidden="true">
              menunggu
            </p>
          </div>
          <p className="mt-4 text-lg">
            {data.anyWait ? `Dilayani dalam ${formatWait(data.anyWait).toLowerCase()}` : formatWait(null)}
          </p>
        </Court>
      }
    >
      <main className="pt-7">
        <h1 className="text-2xl font-semibold">Ambil nomor</h1>
        <Body data={data} activeToken={activeToken} wanted={wanted} />
      </main>
    </CourtPage>
  );
}

function Body({ data, activeToken, wanted }: { data: QueueSnapshot; activeToken: string | null; wanted: Wanted }) {
  // Begitu dikirim, form tidak boleh hilang: jawabannya mungkin tidak sampai, dan hanya
  // dengan mengirim ulang pelanggan menemukan nomor yang sudah ia pegang.
  const [sent, setSent] = useState(false);
  if (activeToken) {
    return (
      <div className="mt-4 grid gap-5 pb-10">
        <p>Kamu sudah punya nomor aktif di HP ini.</p>
        <Link href={`/t/${activeToken}`} className={buttonClass({ size: "lg" })}>
          Lihat nomormu
        </Link>
      </div>
    );
  }
  if (!sent && data.shop.closed === "closed") {
    return <p className="mt-4 pb-10 text-lg">Antrean sedang tutup. Buka lagi pukul {data.shop.openTime}.</p>;
  }
  if (!sent && data.shop.closed === "full") {
    return <p className="mt-4 pb-10 text-lg">Antrean penuh untuk saat ini. Coba lagi sebentar lagi.</p>;
  }
  return <JoinForm data={data} wanted={wanted} onSend={() => setSent(true)} />;
}
