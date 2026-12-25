"use client";

import { Button } from "@/components/button";
import { Field } from "@/components/field";
import { useEditor, type EditState } from "./use-editor";

export type Column = { name: string; label: string; suffix?: string; numeric?: boolean; width: string };

type Props = {
  title: string;
  columns: Column[];
  values: Record<string, string>;
  action: (form: FormData) => Promise<EditState>;
  submitLabel: string;
  /** Baris baru belum punya status aktif. */
  isNew?: boolean;
  /** Baris pertama menjadi kepala tabel; baris setelahnya tidak mengulang label di layar lebar. */
  first?: boolean;
};

export function EditableRow({ title, columns, values: saved, action, submitLabel, isNew = false, first = isNew }: Props) {
  const { form, values, errors, state, pending, dirty, set, submit } = useEditor(saved, action);
  return (
    <form
      ref={form}
      onSubmit={submit}
      noValidate
      aria-label={title}
      className="grid grid-cols-2 items-start gap-x-4 gap-y-3 py-5 md:flex md:py-3"
    >
      {columns.map(({ name, label, suffix, numeric, width }) => (
        <div key={name} className={width}>
          <Field label={label} labelHiddenOnWide={!first} error={errors[name]}>
            {({ className, ...props }) => (
              <span className="relative block">
                <input
                  {...props}
                  className={`${className} ${suffix ? "pr-16" : ""} ${numeric ? "tabular-nums" : ""}`}
                  value={values[name]}
                  onChange={(e) => set(name, e.target.value)}
                  inputMode={numeric ? "numeric" : undefined}
                  autoComplete="off"
                />
                {suffix && (
                  <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 right-3.5 flex items-center text-sm text-redup">
                    {suffix}
                  </span>
                )}
              </span>
            )}
          </Field>
        </div>
      ))}
      <div className={`col-span-2 flex flex-wrap items-center gap-x-5 gap-y-2 ${first ? "md:pt-[1.875rem]" : ""}`}>
        {!isNew && (
          <label className="flex min-h-12 cursor-pointer items-center gap-2.5 font-semibold">
            <input
              type="checkbox"
              checked={values.active === "on"}
              onChange={(e) => set("active", e.target.checked ? "on" : "")}
              className="size-5 accent-lapangan"
            />
            Aktif
          </label>
        )}
        <Button type="submit" variant={isNew ? "utama" : "garis"} disabled={!dirty} pending={pending}>
          {submitLabel}
        </Button>
        <p role="status" className="min-w-20 text-sm font-semibold text-lapangan">
          {state.saved && !dirty ? "Tersimpan" : ""}
        </p>
        {state.formError && (
          <p role="alert" className="w-full font-semibold text-merah">
            {state.formError}
          </p>
        )}
      </div>
    </form>
  );
}
