import Link from "next/link";
import type { ReactNode } from "react";

const tones = {
  hijau: "di-hijau bg-lapangan text-garis",
  kok: "bg-kok text-tinta",
  biru: "di-hijau bg-biru text-garis",
  merah: "di-hijau bg-merah text-garis",
} as const;

export type CourtTone = keyof typeof tones;

type CourtProps = {
  tone?: CourtTone;
  badge?: ReactNode;
  /** Hampir sepenuh layar HP, untuk keadaan yang harus terlihat dari atas meja. */
  tall?: boolean;
  children: ReactNode;
};

/** Bidang berwarna di atas halaman, dibagi garis lapangan 2px. */
export function Court({ tone = "hijau", badge, tall = false, children }: CourtProps) {
  return (
    <div className={`flex flex-col transition-colors duration-180 lg:min-h-dvh ${tall ? "min-h-[72svh]" : ""} ${tones[tone]}`}>
      <header className="flex min-h-14 flex-wrap items-center justify-between gap-x-4 gap-y-1 border-b-2 border-current px-5 py-2 lg:px-10">
        <Link href="/" className="angka -mx-1 inline-flex min-h-12 items-center px-1 text-xl">
          Sela
        </Link>
        {badge}
      </header>
      <div className="flex flex-1 flex-col justify-center px-5 py-7 lg:px-10">{children}</div>
    </div>
  );
}

/** HP: bidang di atas, isi di bawah. Layar lebar: berdampingan. */
export function CourtPage({ court, children }: { court: ReactNode; children: ReactNode }) {
  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-2">
      <div className="lg:sticky lg:top-0 lg:h-dvh">{court}</div>
      <div className="mx-auto w-full max-w-xl px-5 lg:px-10 lg:py-10">{children}</div>
    </div>
  );
}
