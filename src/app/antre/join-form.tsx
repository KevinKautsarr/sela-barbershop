"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { unstable_rethrow } from "next/navigation";
import { Button } from "@/components/button";
import { Choice, ChoiceGroup } from "@/components/choice";
import { Field } from "@/components/field";
import { formatIdr, formatWait } from "@/lib/format";
import { queueErrorMessage } from "@/lib/queue/errors";
import type { FormState, PublicBarber, QueueSnapshot } from "@/lib/queue/types";
import { takeTicketAction } from "./actions";

export function JoinForm({ data }: { data: QueueSnapshot }) {
  const [service, setService] = useState(data.services[0]?.id ?? "");
  const [barber, setBarber] = useState("");
  const [state, setState] = useState<FormState>({});
  const [pending, startTransition] = useTransition();
  const form = useRef<HTMLFormElement>(null);
  const details = useRef<HTMLDetailsElement>(null);
  const errors = state.fieldErrors ?? {};

  useEffect(() => {
    if (state.fieldErrors?.phone || state.fieldErrors?.note) details.current?.setAttribute("open", "");
    form.current?.querySelector<HTMLElement>("[aria-invalid=true]")?.focus();
  }, [state]);

  function submit(event: React.SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    // Radio yang menjadi nonaktif tidak ikut terkirim; tanpa ini pilihan kapster
    // diam-diam berubah menjadi "siapa saja".
    values.set("service", service);
    values.set("barber", barber);
    startTransition(async () => {
      try {
        const next = await takeTicketAction({}, values);
        setState(next ?? {});
      } catch (error) {
        unstable_rethrow(error);
        setState({ formError: queueErrorMessage("UNKNOWN") });
      }
    });
  }

  return (
    <form ref={form} onSubmit={submit} noValidate className="mt-5 grid gap-7">
      <ChoiceGroup legend="Layanan" error={errors.service}>
        {data.services.map((s) => (
          <Choice
            key={s.id}
            name="service"
            value={s.id}
            checked={service === s.id}
            onSelect={setService}
            title={s.name}
            detail={`${s.durationMin} menit`}
            aside={<span className="text-base font-semibold">{formatIdr(s.priceIdr)}</span>}
          />
        ))}
      </ChoiceGroup>

      <ChoiceGroup legend="Kapster" error={errors.barber}>
        <Choice
          name="barber"
          value=""
          checked={barber === ""}
          onSelect={setBarber}
          title="Siapa saja"
          detail="Paling cepat"
          aside={formatWait(data.anyWait)}
        />
        {data.barbers.map((b) => (
          <Choice
            key={b.id}
            name="barber"
            value={b.id}
            checked={barber === b.id}
            onSelect={setBarber}
            title={b.name}
            detail={b.specialty}
            aside={barberAside(b)}
            disabled={b.status !== "available"}
          />
        ))}
      </ChoiceGroup>

      <div className="grid gap-4">
        <Field label="Nama panggilan" hint="Dipakai kapster saat memanggilmu." error={errors.name}>
          {(props) => <input {...props} name="name" autoComplete="given-name" maxLength={60} enterKeyHint="done" />}
        </Field>
        <details ref={details} className="group">
          <summary className="flex min-h-12 cursor-pointer items-center font-semibold text-lapangan underline decoration-2 underline-offset-4 hover:text-lapangan-tua">
            Tambah WhatsApp atau catatan
          </summary>
          <div className="grid gap-4 pt-2">
            <Field
              label="Nomor WhatsApp"
              hint="Hanya dipakai staf untuk menghubungimu. Dihapus setelah 30 hari."
              error={errors.phone}
            >
              {(props) => <input {...props} name="phone" type="tel" autoComplete="tel" placeholder="0812 3456 7890" />}
            </Field>
            <Field label="Catatan model rambut" error={errors.note}>
              {(props) => <textarea {...props} name="note" rows={3} maxLength={200} />}
            </Field>
          </div>
        </details>
      </div>

      <div className="sticky bottom-0 -mx-5 border-t border-tinta/12 bg-matras px-5 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] lg:mx-0 lg:px-0">
        {state.formError && (
          <p role="alert" className="mb-2 font-semibold text-merah">
            {state.formError}
          </p>
        )}
        <Button type="submit" size="lg" pending={pending} className="w-full">
          Ambil nomor
        </Button>
      </div>
    </form>
  );
}

function barberAside(barber: PublicBarber) {
  if (barber.status === "break") return "Istirahat";
  if (barber.status === "off") return "Tidak bertugas";
  return formatWait(barber.wait);
}
