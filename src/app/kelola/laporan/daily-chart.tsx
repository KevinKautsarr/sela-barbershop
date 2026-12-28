"use client";

import { useState } from "react";
import { formatDate, formatIdr } from "@/lib/format";
import { niceMax } from "@/lib/sales/range";
import type { SalesReport } from "@/lib/sales/report";

type Daily = SalesReport["daily"];

/** Nilainya terbaca di satu baris di atas grafik, supaya di HP tidak tertutup jari. */
export function DailyChart({ daily }: { daily: Daily }) {
  const best = daily.reduce((top, d, i) => (d.revenueIdr > daily[top].revenueIdr ? i : top), 0);
  const [active, setActive] = useState<number | null>(null);
  const shown = daily[active ?? best];
  const max = niceMax(daily[best].revenueIdr);

  function pick(event: React.PointerEvent<HTMLDivElement>) {
    const box = event.currentTarget.getBoundingClientRect();
    const index = Math.floor(((event.clientX - box.left) / box.width) * daily.length);
    setActive(Math.min(daily.length - 1, Math.max(0, index)));
  }

  return (
    <figure className="mt-3">
      <figcaption className="flex flex-wrap justify-between gap-x-4">
        <span>
          <strong className="tabular-nums">{formatIdr(shown.revenueIdr)}</strong>{" "}
          <span className="text-redup">
            {formatDate(shown.date)}
            {active === null && ", hari tertinggi"}
          </span>
        </span>
      </figcaption>
      <div aria-hidden="true" className="mt-3">
        <p className="border-t border-tinta/12 pt-0.5 text-sm text-redup tabular-nums">{formatIdr(max)}</p>
        <div
          onPointerMove={pick}
          onPointerDown={pick}
          onPointerLeave={() => setActive(null)}
          className="flex h-36 touch-pan-y items-end border-b border-tepi"
        >
          {daily.map((d, i) => (
            <span key={d.date} className="flex h-full min-w-0 flex-1 items-end justify-center px-px">
              <span
                className={`w-full max-w-6 rounded-t-kartu ${active === i ? "bg-tinta" : "bg-lapangan"}`}
                style={{ height: `${(d.revenueIdr / max) * 100}%` }}
              />
            </span>
          ))}
        </div>
        <p className="mt-1.5 flex justify-between gap-4 text-sm text-redup">
          <span>{formatDate(daily[0].date)}</span>
          <span>{formatDate(daily[daily.length - 1].date)}</span>
        </p>
      </div>
      <details className="mt-1">
        <summary className="min-h-12 cursor-pointer content-center font-semibold text-lapangan underline-offset-4 hover:underline">
          Lihat sebagai tabel
        </summary>
        <table className="w-full">
          <caption className="sr-only">Pendapatan per hari</caption>
          <thead>
            <tr className="text-left text-sm text-redup">
              <th className="py-1.5 font-normal">Hari</th>
              <th className="py-1.5 text-right font-normal">Pendapatan</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-tinta/12 border-y border-tinta/12">
            {daily.map((d) => (
              <tr key={d.date}>
                <td className="py-1.5">{formatDate(d.date)}</td>
                <td className="py-1.5 text-right tabular-nums">{formatIdr(d.revenueIdr)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}
