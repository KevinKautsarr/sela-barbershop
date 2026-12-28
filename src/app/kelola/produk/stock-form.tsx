"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/button";
import { formatCount } from "@/lib/format";
import { adjustStockAction } from "./actions";

export function StockForm({ id, name, stock }: { id: string; name: string; stock: number }) {
  const [amount, setAmount] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const errorId = `stok-${id}`;

  function adjust(direction: 1 | -1) {
    startTransition(async () => {
      try {
        const message = await adjustStockAction(id, amount, direction);
        setError(message);
        if (!message) setAmount("");
      } catch {
        setError("Belum pasti tersimpan. Muat ulang dan periksa stoknya dulu.");
      }
    });
  }

  return (
    <form
      aria-label={`Stok ${name}`}
      onSubmit={(event) => {
        event.preventDefault();
        adjust(1);
      }}
      noValidate
      className="flex flex-wrap items-center gap-x-3 gap-y-2 pb-3"
    >
      <p role="status" className={`w-full tabular-nums md:mr-auto md:w-auto ${stock === 0 ? "font-semibold text-merah" : ""}`}>
        {stock === 0 ? "Stok habis" : `Stok ${formatCount(stock)}`}
      </p>
      <input
        aria-label="Jumlah"
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : undefined}
        inputMode="numeric"
        autoComplete="off"
        maxLength={6}
        value={amount}
        onChange={(e) => setAmount(e.target.value)}
        placeholder="Jumlah"
        className="min-h-12 w-24 rounded-kontrol border border-tepi bg-garis px-3 tabular-nums placeholder:text-redup hover:border-tinta aria-invalid:border-merah"
      />
      <Button type="submit" variant="garis" pending={pending}>
        Tambah
      </Button>
      <Button variant="garis" pending={pending} onClick={() => adjust(-1)}>
        Kurangi
      </Button>
      {error && (
        <p id={errorId} role="alert" className="w-full text-sm font-semibold text-merah">
          {error}
        </p>
      )}
    </form>
  );
}
