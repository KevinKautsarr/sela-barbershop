"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { queueErrorMessage } from "@/lib/queue/errors";

export type EditState = { fieldErrors?: Record<string, string>; formError?: string; saved?: boolean };

/** Satu baris yang bisa diedit di tempat: menyimpan draf sampai server menerimanya. */
export function useEditor<T extends Record<string, string>>(
  saved: T,
  action: (form: FormData) => Promise<EditState>,
) {
  const [draft, setDraft] = useState<Partial<T>>({});
  const [state, setState] = useState<EditState>({});
  const [pending, startTransition] = useTransition();
  const form = useRef<HTMLFormElement>(null);
  const values: T = { ...saved, ...draft };

  useEffect(() => {
    form.current?.querySelector<HTMLElement>("[aria-invalid=true]")?.focus();
  }, [state]);

  return {
    form,
    state,
    pending,
    errors: state.fieldErrors ?? {},
    values,
    dirty: Object.keys(values).some((key) => values[key] !== saved[key]),
    set(name: keyof T & string, value: string) {
      setDraft((now) => ({ ...now, [name]: value }));
      if (state.saved) setState({});
    },
    submit(event: React.SubmitEvent<HTMLFormElement>) {
      event.preventDefault();
      const data = new FormData();
      for (const [name, value] of Object.entries(values)) data.set(name, value);
      startTransition(async () => {
        try {
          const next = await action(data);
          setState(next);
          if (next.saved) setDraft({});
        } catch {
          setState({ formError: queueErrorMessage("UNKNOWN") });
        }
      });
    },
  };
}
