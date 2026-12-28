"use client";

import Link from "next/link";
import { useState } from "react";
import { buttonClass } from "@/components/button";
import { Court, CourtPage } from "@/components/court";
import { FlipNumber } from "@/components/flip-number";
import { LiveBadge } from "@/components/live-badge";
import { formatWait } from "@/lib/format";
import { useLive } from "@/lib/live/use-live";
import { closedLabels, closedMessage } from "@/lib/queue/closed";
import type { QueueSnapshot } from "@/lib/queue/types";
import { JoinForm, type Wanted } from "./join-form";

type Props = { initial: QueueSnapshot; activeToken: string | null; wanted: Wanted; asksContact: boolean };

export function JoinQueue({ initial, activeToken, wanted, asksContact }: Props) {
  const { data, state } = useLive("/api/queue", initial);

  return (
    <CourtPage
      court={
        <Court badge={<LiveBadge state={state} serverTime={data.serverTime} />}>
          <div className="flex flex-wrap items-end gap-x-4 gap-y-3">
            <FlipNumber value={data.waitingCount} label="menunggu" />
            <p className="pb-1 text-xl font-semibold" aria-hidden="true">
              menunggu
            </p>
          </div>
          <p className="mt-4 text-lg">
            {data.shop.closed
              ? closedLabels[data.shop.closed]
              : data.anyWait
                ? `Dilayani dalam ${formatWait(data.anyWait).toLowerCase()}`
                : formatWait(null)}
          </p>
        </Court>
      }
    >
      <main className="pt-7">
        <h1 className="text-2xl font-semibold">Ambil nomor</h1>
        <Body data={data} activeToken={activeToken} wanted={wanted} asksContact={asksContact} />
      </main>
    </CourtPage>
  );
}

function Body({ data, activeToken, wanted, asksContact }: Omit<Props, "initial"> & { data: QueueSnapshot }) {
  // Begitu dikirim, form tidak boleh hilang: jawabannya mungkin tidak sampai, dan hanya
  // dengan mengirim ulang pelanggan menemukan nomor yang sudah ia pegang.
  const [sent, setSent] = useState(false);
  if (activeToken) {
    return (
      <div className="mt-4 grid grid-cols-1 gap-5 pb-10">
        <p>Kamu sudah punya nomor aktif di HP ini.</p>
        <Link href={`/t/${activeToken}`} className={buttonClass({ size: "lg" })}>
          Lihat nomormu
        </Link>
      </div>
    );
  }
  const closed = closedMessage(data.shop);
  if (!sent && closed) return <p className="mt-4 pb-10 text-lg">{closed}</p>;
  return <JoinForm data={data} wanted={wanted} asksContact={asksContact} onSend={() => setSent(true)} />;
}
