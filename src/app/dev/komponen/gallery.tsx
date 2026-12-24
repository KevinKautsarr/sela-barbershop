"use client";

import { useState } from "react";
import { Button } from "@/components/button";
import { Field } from "@/components/field";
import { FlipNumber } from "@/components/flip-number";
import { LiveBadge } from "@/components/live-badge";
import { StatusPill } from "@/components/status-pill";

const time = "2026-12-24T07:32:00Z";

export function Gallery() {
  const [n, setN] = useState(14);
  return (
    <main>
      <section className="di-hijau grid gap-6 bg-lapangan p-6 text-garis">
        <h1 className="text-2xl font-semibold">Komponen</h1>
        <FlipNumber value={n} label="menunggu" />
        <div className="flex flex-wrap gap-3">
          <Button variant="kok" size="lg" onClick={() => setN(n + 1)}>
            Tambah
          </Button>
          <Button variant="kok" size="lg" pending>
            Ambil nomor
          </Button>
        </div>
        <LiveBadge state="live" serverTime={time} />
        <LiveBadge state="polling" serverTime={time} />
        <LiveBadge state="offline" serverTime={time} />
      </section>
      <section className="grid max-w-xl gap-6 p-6">
        <div className="flex flex-wrap gap-2">
          {(["waiting", "called", "serving", "done", "skipped", "cancelled"] as const).map((s) => (
            <StatusPill key={s} status={s} />
          ))}
        </div>
        <div className="flex flex-wrap gap-3">
          <Button>Utama</Button>
          <Button variant="garis">Garis</Button>
          <Button variant="bahaya">Batalkan</Button>
          <Button disabled>Nonaktif</Button>
          <Button size="kapster">Panggil berikutnya</Button>
        </div>
        <Field label="Nama panggilan" hint="Dipakai saat memanggil">
          {(p) => <input {...p} placeholder="Budi" />}
        </Field>
        <Field label="WhatsApp" error="Nomor WhatsApp belum benar. Contoh: 0812 3456 7890.">
          {(p) => <input {...p} defaultValue="12345" />}
        </Field>
        <FlipNumber value={n} label="dipanggil" tone="kok" />
      </section>
    </main>
  );
}
