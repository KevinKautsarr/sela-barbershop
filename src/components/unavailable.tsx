"use client";

import { useEffect } from "react";
import { Button } from "@/components/button";
import { Court } from "@/components/court";

/** Dipakai saat data tidak bisa dibaca, misalnya database sedang mati. Pulih sendiri begitu tersambung. */
export function Unavailable({ retry }: { retry: () => void }) {
  useEffect(() => {
    const timer = setInterval(retry, 10_000);
    return () => clearInterval(timer);
  }, [retry]);

  return (
    <main className="grid min-h-dvh">
      <Court>
        <h1 className="angka max-w-[14ch] text-[clamp(2.25rem,5vw,5.5rem)] leading-[1.05]">Belum tersambung.</h1>
        <p className="mt-4 max-w-[45ch] text-[clamp(1.125rem,1.6vw,2rem)]">
          Data antrean belum bisa dibaca. Halaman ini mencoba lagi sendiri setiap 10 detik.
        </p>
        <Button variant="kok" size="lg" className="mt-7 self-start" onClick={retry}>
          Coba lagi
        </Button>
      </Court>
    </main>
  );
}
