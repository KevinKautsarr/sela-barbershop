import { useId, type ReactNode } from "react";

type ControlProps = {
  id: string;
  "aria-describedby": string | undefined;
  "aria-invalid": true | undefined;
  className: string;
};

type Props = {
  label: string;
  /** Label di layar lebar cukup dibaca pembaca layar, misalnya karena baris di atasnya sudah menampilkannya. */
  labelHiddenOnWide?: boolean;
  hint?: string;
  error?: string;
  children: (props: ControlProps) => ReactNode;
};

const control =
  "scroll-mt-24 scroll-mb-10 min-h-12 w-full rounded-kontrol border border-tepi bg-garis px-3.5 py-2.5 text-base text-tinta caret-lapangan placeholder:text-redup hover:border-tinta aria-invalid:border-merah aria-invalid:ring-1 aria-invalid:ring-merah";

export function Field({ label, labelHiddenOnWide = false, hint, error, children }: Props) {
  const id = useId();
  const hintId = `${id}-petunjuk`;
  const errorId = `${id}-salah`;
  return (
    <div className="grid gap-1.5">
      <label htmlFor={id} className={`font-semibold ${labelHiddenOnWide ? "md:sr-only" : ""}`}>
        {label}
      </label>
      {hint && (
        <p id={hintId} className="text-sm text-redup">
          {hint}
        </p>
      )}
      {children({
        id,
        "aria-describedby": [hint && hintId, error && errorId].filter(Boolean).join(" ") || undefined,
        "aria-invalid": error ? true : undefined,
        className: control,
      })}
      {error && (
        <p id={errorId} className="text-sm font-semibold text-merah">
          {error}
        </p>
      )}
    </div>
  );
}
