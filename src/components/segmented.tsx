type Props<T extends string> = {
  legend: string;
  legendHidden?: boolean;
  name: string;
  options: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
};

/** Pilihan singkat berdampingan. Pilihan turun ke baris baru saat sempit. */
export function Segmented<T extends string>({ legend, legendHidden = false, name, options, value: shown, onChange }: Props<T>) {
  return (
    <fieldset className="min-w-0">
      <legend className={legendHidden ? "sr-only" : "mb-1.5 font-semibold"}>{legend}</legend>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(5.5rem,1fr))] gap-px overflow-hidden rounded-kontrol border border-tepi bg-tepi">
        {options.map(({ value, label }) => (
          <label
            key={value}
            className="relative flex min-h-12 cursor-pointer items-center justify-center bg-garis font-semibold transition-colors duration-180 not-has-checked:hover:bg-matras has-checked:bg-lapangan has-checked:text-garis has-focus-visible:outline-3 has-focus-visible:-outline-offset-3 has-focus-visible:outline-biru"
          >
            <input
              type="radio"
              name={name}
              checked={shown === value}
              onChange={() => onChange(value)}
              className="absolute inset-0 cursor-pointer opacity-0"
            />
            {label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
