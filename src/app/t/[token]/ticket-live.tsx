"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useTransition } from "react";
import { Button, buttonClass } from "@/components/button";
import { Court, CourtPage, type CourtTone } from "@/components/court";
import { FlipNumber } from "@/components/flip-number";
import { CallIcon, CheckIcon } from "@/components/icons";
import { LiveBadge } from "@/components/live-badge";
import { StatusPill } from "@/components/status-pill";
import { createChime, type Chime } from "@/lib/alert";
import { formatClock, formatIdr, formatTurnTime, formatWait } from "@/lib/format";
import { useLive } from "@/lib/live/use-live";
import { queueErrorMessage } from "@/lib/queue/errors";
import { ticketHeadline } from "@/lib/queue/headline";
import type { ActionResult, TicketStatus, TicketView } from "@/lib/queue/types";
import { cancelTicketAction, releasePreferenceAction } from "./actions";
import { ReviewForm } from "./review-form";

const tones: Record<TicketStatus, CourtTone> = {
  waiting: "hijau",
  called: "kok",
  serving: "biru",
  done: "hijau",
  skipped: "merah",
  cancelled: "hijau",
};
const finished = (status: TicketStatus) => status === "done" || status === "cancelled";

export function TicketLive({ token, initial }: { token: string; initial: TicketView }) {
  const [active, setActive] = useState(!finished(initial.status));
  const { data, state, refresh } = useLive(`/api/tickets/${token}`, initial, active);
  if (active && finished(data.status)) setActive(false);

  const [chime] = useState<Chime>(createChime);
  const [armed, setArmed] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const previous = useRef(initial.status);

  useEffect(() => {
    document.title = data.status === "called" ? "Giliranmu! · Sela" : `Nomor ${data.number} · Sela`;
    if (data.status === "called" && previous.current !== "called") {
      chime.play();
      navigator.vibrate?.([300, 150, 300]);
    }
    previous.current = data.status;
  }, [data.status, data.number, chime]);

  function run(action: (token: string) => Promise<ActionResult>) {
    setError(null);
    startTransition(async () => {
      try {
        const result = await action(token);
        if (!result.ok) setError(result.message);
      } catch {
        setError(queueErrorMessage("UNKNOWN"));
      }
      refresh();
    });
  }

  const headline = ticketHeadline(data);
  const counting = data.status === "waiting" && data.ahead !== null && data.ahead > 0;

  return (
    <main>
      <CourtPage
        court={
          <Court
            tone={tones[data.status]}
            tall={data.status === "called"}
            badge={active && <LiveBadge state={state} serverTime={data.serverTime} />}
          >
            <p className="angka text-2xl leading-none">Nomor {data.number}</p>
            {counting ? (
              <h1 aria-label={headline} className="mt-4 text-2xl font-semibold">
                <FlipNumber value={data.ahead!} label="orang lagi sebelum kamu" />
                <span aria-hidden="true" className="mt-4 block">
                  orang lagi sebelum kamu
                </span>
              </h1>
            ) : (
              <h1
                className={`angka mt-4 max-w-[14ch] leading-[1.05] tracking-[-0.01em] ${data.status === "called" ? "text-[min(12vw,4.5rem)]" : "text-3xl lg:text-[3.5rem]"}`}
              >
                {/* "Kursi 3" tidak boleh terpisah baris. */}
                {headline.replace(/Kursi (\d)/, "Kursi\u00a0$1")}
              </h1>
            )}
            {data.status === "waiting" && data.wait && (
              <div className="mt-3 text-lg tabular-nums">
                <p>{data.wait.low === 0 ? formatWait(data.wait) : `Kira-kira ${formatWait(data.wait)}`}</p>
                <p className="font-semibold">Giliranmu {formatTurnTime(data.serverTime, data.wait)}</p>
              </div>
            )}
            {data.status === "waiting" && (
              <p className="mt-3">
                {data.shop.address}
                <a
                  href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${data.shop.name}, ${data.shop.address}`)}`}
                  target="_blank"
                  rel="noreferrer"
                  className="flex min-h-12 w-fit items-center font-semibold underline decoration-2 underline-offset-4"
                >
                  Buka peta
                </a>
              </p>
            )}
            {data.holdUntil && (
              <p className="mt-5 max-w-[32ch] text-lg font-semibold">
                {data.serverTime < data.holdUntil
                  ? `Kamu ditunggu sampai sekitar pukul ${formatClock(data.holdUntil)}. Setelah itu nomormu bisa dilewati.`
                  : "Segera ke kursi. Nomormu bisa dilewati."}
              </p>
            )}
            <p className="sr-only" aria-live={data.status === "called" ? "assertive" : "polite"}>
              {headline}
            </p>
          </Court>
        }
      >
        <div className="grid grid-cols-1 gap-6 py-7">
          {data.preferredUnavailable && (
            <section className="grid grid-cols-1 gap-3 rounded-panel border border-tepi bg-garis p-4">
              <p>{data.preferredBarberName} sedang tidak menerima pelanggan. Mau pindah ke siapa saja?</p>
              <Button pending={pending} onClick={() => run(releasePreferenceAction)}>
                Pindah ke siapa saja
              </Button>
            </section>
          )}

          {data.status === "waiting" && (
            <section className="grid grid-cols-1 gap-3">
              <p>Biarkan halaman ini terbuka supaya kamu tahu saat dipanggil. Kalau ditutup, tidak ada pemberitahuan.</p>
              {armed ? (
                <p role="status" className="flex min-h-12 items-center gap-2 font-semibold text-lapangan">
                  <CheckIcon />
                  Bunyi menyala
                </p>
              ) : (
                <Button
                  onClick={() => void chime.arm().then(() => setArmed(true), () => setError("Bunyi tidak bisa dinyalakan di browser ini."))}
                >
                  <CallIcon />
                  Nyalakan bunyi
                </Button>
              )}
            </section>
          )}

          {data.status === "done" && <ReviewForm token={token} barberName={data.barber?.name ?? "kapstermu"} reviewed={data.reviewed} />}

          <dl className="divide-y divide-tinta/12 border-y border-tinta/12">
            <Row label="Nama">{data.customerName}</Row>
            <Row label="Layanan">{data.serviceName}</Row>
            <Row label="Kapster">{data.barber?.name ?? data.preferredBarberName ?? "Siapa saja"}</Row>
            <Row label="Harga">{formatIdr(data.priceIdr)}</Row>
            <Row label="Status">
              <StatusPill status={data.status} />
            </Row>
          </dl>

          {error && (
            <p role="alert" className="font-semibold text-merah">
              {error}
            </p>
          )}
          {(data.status === "waiting" || data.status === "called") && (
            <Cancel pending={pending} onConfirm={() => run(cancelTicketAction)} />
          )}
          {finished(data.status) && (
            <Link href="/antre" className={buttonClass({ size: "lg" })}>
              Ambil nomor baru
            </Link>
          )}
        </div>
      </CourtPage>
    </main>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex min-h-12 flex-wrap items-center justify-between gap-x-4 py-2">
      <dt className="shrink-0 text-redup">{label}</dt>
      <dd className="ml-auto min-w-0 text-right font-semibold wrap-anywhere">{children}</dd>
    </div>
  );
}

function Cancel({ pending, onConfirm }: { pending: boolean; onConfirm: () => void }) {
  const [asking, setAsking] = useState(false);
  if (!asking) {
    return (
      <button
        type="button"
        onClick={() => setAsking(true)}
        className="min-h-12 justify-self-start rounded-kontrol font-semibold text-merah underline decoration-2 underline-offset-4 hover:text-tinta"
      >
        Batalkan nomor
      </button>
    );
  }
  return (
    <div className="grid grid-cols-1 gap-3">
      <p>Yakin batal? Posisimu di antrean akan hilang.</p>
      <div className="flex flex-wrap gap-3">
        <Button variant="bahaya" pending={pending} onClick={onConfirm}>
          Ya, batalkan
        </Button>
        <Button variant="garis" disabled={pending} onClick={() => setAsking(false)}>
          Tidak jadi
        </Button>
      </div>
    </div>
  );
}
