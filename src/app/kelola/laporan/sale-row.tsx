"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/button";
import { formatClock, formatDate, formatIdr } from "@/lib/format";
import { methodName, type RecentSale } from "@/lib/sales/types";
import { voidSaleAction } from "./actions";

export function SaleRow({ sale, showDate }: { sale: RecentSale & { date: string }; showDate: boolean }) {
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const clock = formatClock(sale.createdAt);
  const name = sale.number === null ? `produk pukul ${clock}` : `nomor ${sale.number}`;

  function cancel() {
    startTransition(async () => {
      try {
        const result = await voidSaleAction(sale.id);
        setError(result.ok ? null : result.message);
        if (result.ok) setAsking(false);
      } catch {
        setError("Belum pasti dibatalkan. Coba lagi, stok tidak akan kembali dua kali.");
      }
    });
  }

  return (
    <li className="py-3">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
        <span className="min-w-0 flex-1 basis-40">
          <span className={`block wrap-anywhere ${sale.voided ? "text-redup line-through" : ""}`}>{sale.items}</span>
          <span className="block text-sm text-redup">
            {showDate && `${formatDate(sale.date)}, `}
            {clock}, {sale.number === null ? "tanpa nomor" : `nomor ${sale.number}`}, {methodName[sale.method]}
          </span>
        </span>
        <span className="ml-auto flex flex-wrap items-center justify-end gap-x-4">
          <span className={`tabular-nums ${sale.voided ? "text-redup line-through" : ""}`}>{formatIdr(sale.totalIdr)}</span>
          {sale.voided ? (
            <span className="font-semibold">Dibatalkan</span>
          ) : (
            !asking && (
              <button
                type="button"
                aria-label={`Batalkan transaksi ${name}`}
                onClick={() => setAsking(true)}
                className="min-h-12 text-sm font-semibold text-redup underline underline-offset-4 hover:text-merah"
              >
                Batalkan
              </button>
            )
          )}
        </span>
      </div>
      {asking && !sale.voided && (
        <div className="mt-2 grid grid-cols-1 gap-3">
          <p>
            <strong className="font-semibold">
              Batalkan {name}, {formatIdr(sale.totalIdr)}?
            </strong>{" "}
            Stok produknya kembali{sale.number !== null && " dan nomornya bisa dibayar lagi"}.
          </p>
          {error && (
            <p role="alert" className="font-semibold text-merah">
              {error}
            </p>
          )}
          <div className="flex flex-wrap gap-3">
            <Button variant="bahaya" pending={pending} onClick={cancel}>
              Ya, batalkan
            </Button>
            <Button variant="garis" disabled={pending} onClick={() => setAsking(false)}>
              Tidak jadi
            </Button>
          </div>
        </div>
      )}
    </li>
  );
}
