"use client";

import { useState } from "react";

type Props = {
  value: number;
  /** Kata setelah angka untuk pembaca layar, misalnya "menunggu". */
  label: string;
  minDigits?: number;
  size?: "hp" | "tv";
  tone?: "hijau" | "kok";
};

/** Papan skor: hanya digit yang berubah yang membalik. */
export function FlipNumber({ value, label, minDigits = 2, size = "hp", tone = "hijau" }: Props) {
  const digits = [...String(value).padStart(minDigits, "0")];
  return (
    <span className={size === "tv" ? "angka-tv" : "angka-hp"} data-panjang={digits.length > 2 || undefined}>
      <span className="sr-only">{`${value} ${label}`}</span>
      <span aria-hidden="true" className="papan" data-tone={tone}>
        {digits.map((digit, i) => (
          // Kunci dari kanan: digit satuan tetap satuan saat angka bertambah panjang.
          <Digit key={digits.length - i} digit={digit} />
        ))}
      </span>
    </span>
  );
}

function Digit({ digit }: { digit: string }) {
  const [shown, setShown] = useState(digit);
  const [previous, setPrevious] = useState<string | null>(null);
  if (digit !== shown) {
    setPrevious(shown);
    setShown(digit);
  }

  return (
    <span className="kartu" data-digit={shown} data-flipping={previous === null ? undefined : ""}>
      <Half side="atas" digit={shown} />
      <Half side="bawah" digit={previous ?? shown} />
      {previous !== null && (
        // Kunci membuat animasi mulai dari awal di setiap perubahan.
        <span key={`${previous}-${shown}`}>
          <Half side="atas" digit={previous} flap />
          <Half side="bawah" digit={shown} flap />
        </span>
      )}
    </span>
  );
}

function Half({ side, digit, flap }: { side: "atas" | "bawah"; digit: string; flap?: boolean }) {
  return (
    <span className={`paruh paruh-${side}${flap ? " paruh-balik" : ""}`}>
      <span>{digit}</span>
    </span>
  );
}
