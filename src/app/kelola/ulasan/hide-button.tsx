"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/button";
import { queueErrorMessage } from "@/lib/queue/errors";
import { setHiddenAction } from "./actions";

export function HideButton({ ticketId, number, hidden }: { ticketId: string; number: number; hidden: boolean }) {
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const label = hidden ? "Tampilkan" : "Sembunyikan";
  return (
    <>
      <Button
        variant="garis"
        className="ml-auto"
        pending={pending}
        aria-label={`${label} komentar nomor ${number}`}
        onClick={() =>
          startTransition(async () => {
            try {
              const result = await setHiddenAction(ticketId, !hidden);
              setError(result.ok ? null : result.message);
            } catch {
              setError(queueErrorMessage("UNKNOWN"));
            }
          })
        }
      >
        {label}
      </Button>
      {error && (
        <p role="alert" className="w-full font-semibold text-merah">
          {error}
        </p>
      )}
    </>
  );
}
