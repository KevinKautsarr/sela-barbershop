"use client";

import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import { unstable_rethrow } from "next/navigation";
import { Button } from "@/components/button";
import { Choice, ChoiceGroup } from "@/components/choice";
import { Field } from "@/components/field";
import { formatIdr, formatWait } from "@/lib/format";
import { queueErrorMessage } from "@/lib/queue/errors";
import type { JoinState, PublicBarber, QueueSnapshot } from "@/lib/queue/types";
import { takeTicketAction } from "./actions";

export function JoinForm({ data, onSend }: { data: QueueSnapshot; onSend: () => void }) {
  // `action` membuat form tetap bekerja sebelum JavaScript dimuat; setelah itu submit() yang mengirim,
  // supaya isian tidak dikosongkan React dan jaringan putus bisa ditangani.
  const [early, action] = useActionState<JoinState, FormData>(takeTicketAction, {});
  const [later, setState] = useState<JoinState | null>(null);
  const state = later ?? early;
  const typed = early.values;
  const [pending, startTransition] = useTransition();
  const form = useRef<HTMLFormElement>(null);
  const details = useRef<HTMLDetailsElement>(null);
  const errors = state.fieldErrors ?? {};

  useEffect(() => {
    if (state.fieldErrors?.phone || state.fieldErrors?.note) details.current?.setAttribute("open", "");
    form.current?.querySelector<HTMLElement>("[data-invalid], [aria-invalid=true]")?.focus();
  }, [state]);

  function submit(event: React.SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    onSend();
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
    <form ref={form} action={action} onSubmit={submit} noValidate className="mt-5 grid gap-7">
      <ChoiceGroup legend="Layanan" error={errors.service}>
        {data.services.map((s, i) => (
          <Choice
            key={s.id}
            name="service"
            value={s.id}
            defaultChecked={typed ? typed.service === s.id : i === 0}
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
          defaultChecked={!typed?.barber}
          title="Siapa saja"
          detail="Paling cepat"
          aside={formatWait(data.anyWait)}
        />
        {data.barbers.map((b) => (
          <Choice
            key={b.id}
            name="barber"
            value={b.id}
            defaultChecked={typed?.barber === b.id}
            title={b.name}
            detail={b.specialty}
            aside={barberAside(b)}
            disabled={b.status !== "available"}
          />
        ))}
      </ChoiceGroup>

      <div className="grid gap-4">
        <Field label="Nama panggilan" hint="Dipakai kapster saat memanggilmu." error={errors.name}>
          {(props) => <input {...props} name="name" defaultValue={typed?.name} autoComplete="given-name" maxLength={60} enterKeyHint="done" />}
        </Field>
        <details ref={details} open={Boolean(typed?.phone || typed?.note)} className="group">
          <summary className="flex min-h-12 cursor-pointer items-center font-semibold text-lapangan underline decoration-2 underline-offset-4 hover:text-lapangan-tua">
            Tambah WhatsApp atau catatan
          </summary>
          <div className="grid gap-4 pt-2">
            <Field
              label="Nomor WhatsApp"
              hint="Hanya dipakai staf untuk menghubungimu. Dihapus setelah 30 hari."
              error={errors.phone}
            >
              {(props) => <input {...props} name="phone" defaultValue={typed?.phone} type="tel" autoComplete="tel" placeholder="0812 3456 7890" />}
            </Field>
            <Field label="Catatan model rambut" error={errors.note}>
              {(props) => <textarea {...props} name="note" defaultValue={typed?.note} rows={3} maxLength={200} />}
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
