import { useId, type ReactNode } from "react";

export function ChoiceGroup({ legend, error, children }: { legend: string; error?: string; children: ReactNode }) {
  const errorId = useId();
  return (
    <fieldset
      aria-describedby={error ? errorId : undefined}
      data-invalid={error ? true : undefined}
      tabIndex={error ? -1 : undefined}
      className="min-w-0 scroll-mt-4 rounded-panel"
    >
      <legend className="mb-2 text-lg font-semibold">{legend}</legend>
      {error && (
        <p id={errorId} role="alert" className="mb-2 text-sm font-semibold text-merah">
          {error}
        </p>
      )}
      <div className="divide-y divide-tinta/12 overflow-hidden rounded-panel border border-tepi bg-garis">{children}</div>
    </fieldset>
  );
}

type ChoiceProps = {
  name: string;
  value: string;
  /** Tidak dikendalikan React, supaya pilihan sebelum JavaScript dimuat tidak hilang. */
  defaultChecked?: boolean;
  title: string;
  detail?: string | null;
  aside: ReactNode;
  disabled?: boolean;
};

export function Choice({ name, value, defaultChecked = false, title, detail, aside, disabled }: ChoiceProps) {
  return (
    <label className="group/pilih flex min-h-14 cursor-pointer flex-wrap items-center gap-x-3 px-4 py-2.5 transition-colors duration-180 not-has-checked:hover:bg-matras/60 has-checked:bg-lapangan has-checked:text-garis has-focus-visible:outline-3 has-focus-visible:-outline-offset-3 has-focus-visible:outline-biru has-checked:has-focus-visible:outline-kok has-disabled:cursor-not-allowed has-disabled:text-redup">
      <input
        type="radio"
        name={name}
        value={value}
        defaultChecked={defaultChecked}
        disabled={disabled}
        className="size-5 shrink-0 appearance-none rounded-full border-2 border-tepi bg-garis outline-none checked:border-[6px] checked:border-garis checked:bg-lapangan disabled:border-tepi/50"
      />
      <span className="min-w-0 flex-1 basis-32">
        <span className="block font-semibold">{title}</span>
        {detail && <span className="block text-sm text-redup group-has-checked/pilih:text-garis">{detail}</span>}
      </span>
      <span className="ml-auto text-right text-sm tabular-nums">{aside}</span>
    </label>
  );
}
