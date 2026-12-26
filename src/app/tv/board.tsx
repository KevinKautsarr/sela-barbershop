"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/button";
import { FlipNumber } from "@/components/flip-number";
import { CallIcon } from "@/components/icons";
import { LiveBadge } from "@/components/live-badge";
import { StatusPill } from "@/components/status-pill";
import { createChime, type Chime } from "@/lib/alert";
import { formatClock } from "@/lib/format";
import { useLive } from "@/lib/live/use-live";
import { closedLabels, idleLabel, isResting } from "@/lib/queue/closed";
import { latestCalled } from "@/lib/queue/latest-called";
import type { PublicBarber, QueueSnapshot } from "@/lib/queue/types";

export function Board({ initial, qr }: { initial: QueueSnapshot; qr: string }) {
  const { data, state } = useLive("/api/queue", initial);
  const [chime] = useState<Chime>(createChime);
  const [armed, setArmed] = useState(false);
  const latest = latestCalled(data.barbers);
  const resting = isResting(data);
  const callKey = latest?.current?.calledAt ?? null;
  const announced = useRef(callKey);
  const clock = useServerClock(data.serverTime);
  useWakeLock();

  useEffect(() => {
    // Hanya panggilan yang lebih baru; selesai dipanggil tidak membunyikan yang lama.
    if (callKey && (!announced.current || callKey > announced.current)) {
      chime.play();
      announced.current = callKey;
    }
  }, [callKey, chime]);

  return (
    <main className="di-hijau grid h-dvh grid-rows-[auto_1fr_auto] overflow-hidden bg-lapangan-tua text-garis">
      <header className="flex items-center gap-8 border-b-2 border-garis px-[3vw] py-[1.5vh]">
        <h1 className="angka text-[clamp(1.5rem,2vw,2.5rem)]">{data.shop.name}</h1>
        <LiveBadge state={state} serverTime={data.serverTime} size="tv" />
        <div className="ml-auto flex items-center gap-8">
          {!armed && (
            <Button variant="garis" size="tv" onClick={() => void chime.arm().then(() => setArmed(true), () => {})}>
              <CallIcon />
              Nyalakan suara
            </Button>
          )}
          <span data-testid="jam" className="angka text-[clamp(1.5rem,2vw,2.5rem)]">
            {formatClock(clock)}
          </span>
        </div>
      </header>

      <div className="grid min-h-0 grid-cols-[1.15fr_1fr]">
        <section
          aria-label="Dipanggil"
          className="flex min-h-0 flex-col justify-center gap-[2.5vh] border-r-2 border-garis px-[3vw]"
        >
          {latest?.current ? (
            <>
              <p className="text-[clamp(1.75rem,3vw,3.5rem)] leading-none font-semibold">Dipanggil</p>
              <FlipNumber value={latest.current.number} label="dipanggil" size="tv" tone="kok" />
              <p className="angka text-[clamp(1.75rem,3.4vw,4rem)] leading-none">
                Kursi {latest.chairNo} · {latest.name}
              </p>
            </>
          ) : (
            <p className="angka max-w-[12ch] text-[clamp(2.5rem,5vw,6rem)] leading-tight">
              {resting ? `Tutup. Buka lagi pukul ${data.shop.openTime}.` : "Menunggu panggilan berikutnya"}
            </p>
          )}
        </section>

        <ul aria-label="Semua kursi" className="grid min-h-0 auto-rows-fr divide-y divide-garis/30">
          {data.barbers.map((b) => (
            <Chair key={b.id} barber={b} resting={resting} />
          ))}
        </ul>
      </div>

      <footer className="flex items-center gap-8 border-t-2 border-garis bg-lapangan px-[3vw] py-[1.5vh]">
        <p className="text-[clamp(1.25rem,1.8vw,2.25rem)] font-semibold">Berikutnya</p>
        <ol aria-label="Berikutnya" className="flex min-w-0 flex-1 flex-wrap gap-x-[3vw]">
          {/* Siapa saja yang segera dipanggil. Diurutkan karena urutan perkiraan terlihat seperti salah hitung. */}
          {data.nextNumbers.toSorted((a, b) => a - b).map((n) => (
            <li key={n} className="angka text-[clamp(2.5rem,4vw,5rem)] leading-none">
              {n}
            </li>
          ))}
          {data.nextNumbers.length === 0 && <li className="text-[clamp(1.25rem,1.8vw,2.25rem)]">Belum ada antrean</li>}
        </ol>
        <p className="max-w-[12ch] text-right text-[clamp(1.25rem,1.8vw,2.25rem)] leading-tight font-semibold">
          {data.shop.closed ? closedLabels[data.shop.closed] : "Scan untuk ambil nomor"}
        </p>
        {!data.shop.closed && (
          // eslint-disable-next-line @next/next/no-img-element -- data URI, tidak perlu dioptimalkan
          <img src={qr} alt="QR untuk mengambil nomor" className="size-[max(200px,20vh)] shrink-0 rounded-kontrol bg-garis" />
        )}
      </footer>
    </main>
  );
}

function Chair({ barber, resting }: { barber: PublicBarber; resting: boolean }) {
  return (
    <li className="grid min-h-0 grid-cols-[4.5em_1fr_auto_6.5em] items-center gap-x-[1.25vw] px-[3vw] text-[clamp(1.125rem,1.8vw,2.375rem)]">
      <span>Kursi {barber.chairNo}</span>
      <span className="min-w-0 truncate font-semibold">{barber.name}</span>
      {barber.current ? (
        <>
          <span className="angka text-[2em] leading-none">{barber.current.number}</span>
          <span>
            <StatusPill status={barber.current.status} size="tv" />
          </span>
        </>
      ) : (
        <span className="col-span-2 justify-self-end">{idleLabel(barber, resting, "Kosong")}</span>
      )}
    </li>
  );
}

/** Jam dinding yang terus berjalan, dicocokkan ke jam server karena jam TV sering salah. */
function useServerClock(serverTime: string) {
  const [clock, setClock] = useState(serverTime);
  useEffect(() => {
    const offset = Date.parse(serverTime) - Date.now();
    const timer = setInterval(() => setClock(new Date(Date.now() + offset).toISOString()), 1_000);
    return () => clearInterval(timer);
  }, [serverTime]);
  return clock;
}

/** Menjaga TV tetap menyala jika browser mendukung. */
function useWakeLock() {
  useEffect(() => {
    let lock: WakeLockSentinel | null = null;
    const request = async () => {
      if (document.visibilityState !== "visible" || !("wakeLock" in navigator)) return;
      lock = await navigator.wakeLock.request("screen").catch(() => null);
    };
    void request();
    document.addEventListener("visibilitychange", request);
    return () => {
      document.removeEventListener("visibilitychange", request);
      void lock?.release();
    };
  }, []);
}
