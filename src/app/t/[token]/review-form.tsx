"use client";

import { useRef, useState, useTransition } from "react";
import { Button } from "@/components/button";
import { Field } from "@/components/field";
import { StarIcon } from "@/components/icons";
import { queueErrorMessage } from "@/lib/queue/errors";
import { submitReviewAction } from "./actions";

const stars = [1, 2, 3, 4, 5];

export function ReviewForm({ token, barberName, reviewed }: { token: string; barberName: string; reviewed: boolean }) {
  const [sent, setSent] = useState(reviewed);
  const [rating, setRating] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const first = useRef<HTMLInputElement>(null);

  if (sent) {
    return (
      <p role="status" className="text-lg font-semibold">
        Terima kasih, ulasanmu tersimpan.
      </p>
    );
  }

  function submit(event: React.SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (rating === 0) {
      setError("Pilih 1 sampai 5 bintang dulu.");
      first.current?.focus();
      return;
    }
    const comment = String(new FormData(event.currentTarget).get("comment") ?? "");
    setError(null);
    startTransition(async () => {
      try {
        const result = await submitReviewAction(token, rating, comment);
        if (result.ok) setSent(true);
        else setError(result.message);
      } catch {
        setError(queueErrorMessage("UNKNOWN"));
      }
    });
  }

  return (
    <form onSubmit={submit} noValidate className="grid grid-cols-1 gap-4">
      <fieldset className="min-w-0">
        <legend className="text-lg font-semibold">Bagaimana potongan dari {barberName}?</legend>
        <div className="mt-2 -ml-2 grid max-w-72 grid-cols-5">
          {stars.map((value) => (
            <label
              key={value}
              className="relative flex min-h-13 cursor-pointer items-center justify-center rounded-kontrol text-lapangan has-focus-visible:outline-3 has-focus-visible:-outline-offset-2 has-focus-visible:outline-biru"
            >
              <input
                ref={value === 1 ? first : undefined}
                type="radio"
                name="rating"
                value={value}
                checked={rating === value}
                onChange={() => {
                  setRating(value);
                  setError(null);
                }}
                className="absolute inset-0 cursor-pointer opacity-0"
              />
              <StarIcon filled={value <= rating} className="size-9 max-w-full" />
              <span className="sr-only">{value} dari 5</span>
            </label>
          ))}
        </div>
      </fieldset>
      <Field label="Komentar" hint="Boleh dikosongkan. Tampil di situs tanpa namamu.">
        {(props) => <textarea {...props} name="comment" rows={3} maxLength={280} />}
      </Field>
      {error && (
        <p role="alert" className="font-semibold text-merah">
          {error}
        </p>
      )}
      <Button type="submit" pending={pending}>
        Kirim ulasan
      </Button>
    </form>
  );
}
