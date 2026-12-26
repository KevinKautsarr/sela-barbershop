"use client";

import { useEffect, useOptimistic, useState, useTransition } from "react";
import { Button } from "@/components/button";
import { LiveBadge } from "@/components/live-badge";
import { StaffHeader, StaffLink } from "@/components/staff-header";
import { StatusPill } from "@/components/status-pill";
import type { StaffRole } from "@/lib/auth";
import { useLive } from "@/lib/live/use-live";
import { queueErrorMessage } from "@/lib/queue/errors";
import type { StaffQueue, StaffTicket } from "@/lib/queue/staff-queue";
import type { ActionResult, BarberStatus, PublicBarber } from "@/lib/queue/types";
import { callNextAction, setStatusAction, transitionAction } from "./actions";
import { WalkInForm } from "./walk-in-form";

/** Sama dengan batas 'reopen' di database. */
const UNDO_MS = 2 * 60_000;

type Props = { initial: StaffQueue; ownBarberId: string | null; role: StaffRole };

export function Panel({ initial, ownBarberId, role }: Props) {
  const { data, state, refresh } = useLive("/api/staff/queue", initial);
  const [chosen, setChosen] = useState(ownBarberId ?? initial.barbers[0]?.id ?? "");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [finished, setFinished] = useState<StaffTicket | null>(null);

  useEffect(() => {
    if (!finished) return;
    const timer = setTimeout(() => setFinished(null), UNDO_MS);
    return () => clearTimeout(timer);
  }, [finished]);

  const barber = data.barbers.find((b) => b.id === chosen) ?? null;
  const current = data.tickets.find((t) => t.barberId === chosen && (t.status === "called" || t.status === "serving"));
  const waiting = data.tickets.filter((t) => t.status === "waiting");
  const skipped = data.tickets.filter((t) => t.status === "skipped");
  // Aturan yang sama dengan call_next di database.
  const next = waiting.find((t) => t.preferredBarberId === null || t.preferredBarberId === chosen);

  function run(action: () => Promise<ActionResult>, justFinished: StaffTicket | null = null) {
    setError(null);
    startTransition(async () => {
      try {
        const result = await action();
        if (result.ok) setFinished(justFinished);
        else setError(result.message);
      } catch {
        setError(queueErrorMessage("UNKNOWN"));
      }
      refresh();
    });
  }

  return (
    <div className="flex min-h-dvh flex-col">
      <StaffHeader badge={<LiveBadge state={state} serverTime={data.serverTime} />}>
        {role === "owner" && <StaffLink href="/kelola">Kelola</StaffLink>}
      </StaffHeader>

      <main className="mx-auto grid w-full max-w-6xl flex-1 grid-cols-1 content-start gap-7 px-5 pt-5 md:grid-cols-2 md:gap-10 md:pt-8">
        <h1 className="sr-only">Panel kapster</h1>
        <div className="grid grid-cols-1 content-start gap-5">
          <div className="grid grid-cols-1 gap-4">
            {ownBarberId === null ? (
              <label className="grid grid-cols-1 gap-1.5 font-semibold">
                Bertindak untuk
                <select
                  value={chosen}
                  onChange={(e) => setChosen(e.target.value)}
                  className="min-h-12 rounded-kontrol border border-tepi bg-garis px-3 font-normal hover:border-tinta"
                >
                  {data.barbers.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name} (Kursi {b.chairNo})
                    </option>
                  ))}
                </select>
              </label>
            ) : (
              <p className="text-lg font-semibold">
                {barber ? `${barber.name} · Kursi ${barber.chairNo}` : "Akunmu sedang tidak aktif sebagai kapster."}
              </p>
            )}
            {barber && (
              <StatusSwitch key={barber.id} barber={barber} onChange={(s) => run(() => setStatusAction(barber.id, s))} />
            )}
          </div>

          <section aria-label="Pelanggan sekarang" className="rounded-panel border border-tepi bg-garis p-5">
            {current ? (
              <CurrentTicket ticket={current} />
            ) : next ? (
              <NextTicket ticket={next} />
            ) : (
              <p className="py-6 text-lg text-redup">Kursi kosong. Belum ada yang bisa dipanggil.</p>
            )}
          </section>

          <div className="bilah-bawah sticky bottom-0 z-10 -mx-5 grid grid-cols-1 gap-3 border-t border-tinta/12 bg-matras px-5 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] md:static md:mx-0 md:border-0 md:p-0">
            {error && (
              <p role="alert" className="font-semibold text-merah">
                {error}
              </p>
            )}
            {current?.status === "called" && (
              <CalledActions
                late={minutesBetween(current.calledAt, data.serverTime)}
                grace={data.graceMinutes}
                pending={pending}
                onSkip={() => run(() => transitionAction(current.id, "skip"))}
                onReturn={() => run(() => transitionAction(current.id, "return"))}
              />
            )}
            {!current && barber && barber.status !== "available" && (
              <p className="text-redup">Ubah status ke Siap untuk memanggil.</p>
            )}
            {!current && finished?.barberId === chosen && (
              <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
                <p role="status">Nomor {finished.number} selesai.</p>
                <Button variant="garis" pending={pending} onClick={() => run(() => transitionAction(finished.id, "reopen"))}>
                  Urungkan
                </Button>
              </div>
            )}
            {current ? (
              <Button
                size="kapster"
                pending={pending}
                onClick={() =>
                  current.status === "called"
                    ? run(() => transitionAction(current.id, "start"))
                    : run(() => transitionAction(current.id, "finish"), current)
                }
              >
                {current.status === "called" ? "Mulai" : "Selesai"}
              </Button>
            ) : (
              <Button
                size="kapster"
                pending={pending}
                disabled={!barber || barber.status !== "available" || !next}
                onClick={() => run(() => callNextAction(chosen))}
              >
                Panggil berikutnya
              </Button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 content-start gap-7 pb-10">
          <section aria-labelledby="menunggu">
            <div className="flex flex-wrap items-baseline justify-between gap-x-4 text-lg font-semibold">
              <h2 id="menunggu">Menunggu</h2>
              {waiting.length > 0 && <p className="tabular-nums">{waiting.length} orang</p>}
            </div>
            {waiting.length === 0 ? (
              <p className="mt-2 text-redup">Belum ada yang menunggu. Nomor baru muncul di sini.</p>
            ) : (
              <ol className="mt-2 divide-y divide-tinta/12 border-y border-tinta/12">
                {waiting.map((t) => (
                  <WaitingRow key={t.id} ticket={t} barbers={data.barbers} chosen={chosen} pending={pending} onAction={(action) => run(() => transitionAction(t.id, action))} />
                ))}
              </ol>
            )}
          </section>

          {skipped.length > 0 && (
            <section aria-labelledby="terlewat">
              <h2 id="terlewat" className="text-lg font-semibold">
                Terlewat
              </h2>
              <ul className="mt-2 divide-y divide-tinta/12 border-y border-tinta/12">
                {skipped.map((t) => (
                  <li key={t.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-2">
                    <span className="angka min-w-10 text-xl">{t.number}</span>
                    <span className="min-w-0 flex-1 basis-24 wrap-anywhere">{t.customerName}</span>
                    <Button
                      variant="garis"
                      pending={pending}
                      aria-label={`Masukkan lagi nomor ${t.number}`}
                      onClick={() => run(() => transitionAction(t.id, "requeue"))}
                    >
                      Masukkan lagi
                    </Button>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <WalkInForm services={data.services} barbers={data.barbers} onAdded={refresh} />
        </div>
      </main>
    </div>
  );
}

function minutesBetween(from: string | null, to: string) {
  return from ? Math.floor((Date.parse(to) - Date.parse(from)) / 60_000) : 0;
}

const statuses: { value: BarberStatus; label: string }[] = [
  { value: "available", label: "Siap" },
  { value: "break", label: "Istirahat" },
  { value: "off", label: "Pulang" },
];

function StatusSwitch({ barber, onChange }: { barber: PublicBarber; onChange: (status: BarberStatus) => void }) {
  const [shown, setShown] = useOptimistic(barber.status);
  const [, startTransition] = useTransition();
  return (
    <fieldset className="min-w-0">
      <legend className="sr-only">Status {barber.name}</legend>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(5.5rem,1fr))] gap-px overflow-hidden rounded-kontrol border border-tepi bg-tepi">
        {statuses.map(({ value, label }) => (
          <label
            key={value}
            className="relative flex min-h-12 cursor-pointer items-center justify-center bg-garis font-semibold transition-colors duration-180 not-has-checked:hover:bg-matras has-checked:bg-lapangan has-checked:text-garis has-focus-visible:outline-3 has-focus-visible:-outline-offset-3 has-focus-visible:outline-biru"
          >
            <input
              type="radio"
              name="status"
              checked={shown === value}
              onChange={() =>
                startTransition(() => {
                  setShown(value);
                  onChange(value);
                })
              }
              className="absolute inset-0 cursor-pointer opacity-0"
            />
            {label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function NextTicket({ ticket }: { ticket: StaffTicket }) {
  return (
    <div className="grid grid-cols-1 gap-2">
      <p className="text-redup">Kursi kosong. Berikutnya:</p>
      <div className="flex items-center gap-4">
        <span className="angka text-3xl leading-none">{ticket.number}</span>
        <p className="min-w-0">
          <span className="block font-semibold wrap-anywhere">{ticket.customerName}</span>
          <span className="block text-sm text-redup">{ticket.serviceName}</span>
        </p>
      </div>
    </div>
  );
}

function CurrentTicket({ ticket }: { ticket: StaffTicket }) {
  return (
    <div className="grid grid-cols-1 gap-3">
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <span className="angka text-[4rem] leading-none">{ticket.number}</span>
        <StatusPill status={ticket.status} />
      </div>
      <p className="text-xl font-semibold wrap-anywhere">{ticket.customerName}</p>
      <p>
        {ticket.serviceName} · {ticket.durationMin} menit
      </p>
      {ticket.note && <p className="rounded-kontrol bg-matras px-3 py-2 wrap-anywhere">{ticket.note}</p>}
      {ticket.phone && (
        <a
          href={`https://wa.me/${ticket.phone}`}
          target="_blank"
          rel="noreferrer"
          className="inline-flex min-h-12 items-center justify-self-start font-semibold text-lapangan underline decoration-2 underline-offset-4 hover:text-lapangan-tua"
        >
          Hubungi lewat WhatsApp
        </a>
      )}
    </div>
  );
}

type CalledProps = { late: number; grace: number; pending: boolean; onSkip: () => void; onReturn: () => void };

function CalledActions({ late, grace, pending, onSkip, onReturn }: CalledProps) {
  const overdue = late >= grace;
  return (
    <>
      {overdue && <p className="font-semibold text-merah">Sudah dipanggil {late} menit.</p>}
      <div className="grid grid-cols-[repeat(auto-fit,minmax(8rem,1fr))] gap-3">
        <Button variant={overdue ? "bahaya" : "garis"} pending={pending} onClick={onSkip}>
          Belum datang
        </Button>
        <Button variant="garis" pending={pending} onClick={onReturn}>
          Kembalikan
        </Button>
      </div>
    </>
  );
}

type RowProps = {
  ticket: StaffTicket;
  barbers: PublicBarber[];
  chosen: string;
  pending: boolean;
  onAction: (action: "release" | "cancel") => void;
};

function WaitingRow({ ticket, barbers, chosen, pending, onAction }: RowProps) {
  const [asking, setAsking] = useState(false);
  const preferred = barbers.find((b) => b.id === ticket.preferredBarberId);
  const mine = ticket.preferredBarberId === null || ticket.preferredBarberId === chosen;
  const stuck = ticket.preferredBarberId !== null && preferred?.status !== "available";
  const name = preferred?.name ?? "Kapster pilihannya";
  return (
    <li className="py-3">
      <div className={`flex flex-wrap items-center gap-x-4 ${mine ? "" : "text-redup"}`}>
        <span className="angka min-w-10 text-xl">{ticket.number}</span>
        <span className="min-w-0 flex-1 basis-24">
          <span className="block font-semibold wrap-anywhere">{ticket.customerName}</span>
          <span className="block text-sm text-redup">
            {ticket.serviceName}
            {preferred && !stuck && `, pilih ${preferred.name}`}
          </span>
        </span>
        {!asking && (
          <button
            type="button"
            aria-label={`Batalkan nomor ${ticket.number}`}
            onClick={() => setAsking(true)}
            className="ml-auto min-h-12 text-sm font-semibold text-redup underline underline-offset-4 hover:text-merah"
          >
            Batalkan
          </button>
        )}
      </div>
      {stuck && !asking && (
        <div className="mt-2 flex flex-wrap items-center justify-between gap-3 pl-14">
          <p className="text-sm">{name} sedang tidak menerima pelanggan.</p>
          <Button
            variant="garis"
            pending={pending}
            aria-label={`Pindahkan nomor ${ticket.number} ke siapa saja`}
            onClick={() => onAction("release")}
          >
            Pindah ke siapa saja
          </Button>
        </div>
      )}
      {asking && (
        <div className="mt-2 flex flex-wrap gap-3 pl-14">
          <Button variant="bahaya" pending={pending} onClick={() => onAction("cancel")}>
            Ya, batalkan
          </Button>
          <Button variant="garis" disabled={pending} onClick={() => setAsking(false)}>
            Tidak jadi
          </Button>
        </div>
      )}
    </li>
  );
}
