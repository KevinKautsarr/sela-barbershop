"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { Button } from "@/components/button";
import { Field } from "@/components/field";
import { queueErrorMessage } from "@/lib/queue/errors";
import type { PublicBarber, PublicService } from "@/lib/queue/types";
import { addWalkInAction, type WalkInState } from "./actions";

type Props = { services: PublicService[]; barbers: PublicBarber[]; onAdded: () => void };

export function WalkInForm({ services, barbers, onAdded }: Props) {
  const [open, setOpen] = useState(false);
  const [key, setKey] = useState("");
  const [state, setState] = useState<WalkInState>({});
  const [pending, startTransition] = useTransition();
  const form = useRef<HTMLFormElement>(null);

  useEffect(() => {
    form.current?.querySelector<HTMLElement>("[aria-invalid=true]")?.focus();
  }, [state]);

  function submit(event: React.SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    values.set("key", key);
    startTransition(async () => {
      try {
        const next = await addWalkInAction({}, values);
        setState(next);
        if (next.added) {
          setOpen(false);
          onAdded();
        }
      } catch {
        setState({ formError: queueErrorMessage("UNKNOWN") });
      }
    });
  }

  return (
    <section aria-label="Tambah pelanggan" className="grid grid-cols-1 gap-4">
      <div role="status">
        {state.added && (
          <p className="flex flex-wrap items-center gap-x-4 rounded-panel bg-lapangan px-5 py-4 text-garis">
            <span className="angka text-3xl" aria-hidden="true">
              {state.added.number}
            </span>
            <span className="min-w-0 font-semibold wrap-anywhere">
              Nomor {state.added.number} untuk {state.added.name}
            </span>
          </p>
        )}
      </div>
      {open ? (
        <form ref={form} onSubmit={submit} noValidate className="grid grid-cols-1 gap-4">
          <Field label="Nama pelanggan" error={state.fieldErrors?.name}>
            {(props) => <input {...props} name="name" autoComplete="off" maxLength={60} autoFocus />}
          </Field>
          <Field label="Layanan" error={state.fieldErrors?.service}>
            {(props) => (
              <select {...props} name="service">
                {services.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.durationMin} menit)
                  </option>
                ))}
              </select>
            )}
          </Field>
          <Field label="Pilihan kapster" error={state.fieldErrors?.barber}>
            {(props) => (
              <select {...props} name="barber">
                <option value="">Siapa saja</option>
                {barbers.map((b) => (
                  <option key={b.id} value={b.id} disabled={b.status !== "available"}>
                    {b.name}
                  </option>
                ))}
              </select>
            )}
          </Field>
          {state.formError && (
            <p role="alert" className="font-semibold text-merah">
              {state.formError}
            </p>
          )}
          <div className="flex gap-3">
            <Button type="submit" pending={pending}>
              Beri nomor
            </Button>
            <Button variant="garis" disabled={pending} onClick={() => setOpen(false)}>
              Tutup
            </Button>
          </div>
        </form>
      ) : (
        <Button
          variant="garis"
          onClick={() => {
            setState({});
            setKey(crypto.randomUUID());
            setOpen(true);
          }}
        >
          Tambah pelanggan
        </Button>
      )}
    </section>
  );
}
