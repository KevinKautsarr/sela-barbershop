import type { ComponentProps } from "react";

const variants = {
  utama: "bg-lapangan text-garis hover:bg-lapangan-tua",
  kok: "bg-kok text-tinta hover:bg-garis",
  garis: "border border-tepi bg-garis text-tinta hover:border-tinta hover:bg-matras",
  bahaya: "border border-merah bg-garis text-merah hover:bg-merah hover:text-garis",
} as const;

const sizes = {
  md: "min-h-12 px-4 text-base",
  lg: "min-h-14 px-6 text-lg",
  kapster: "min-h-18 px-6 text-xl",
  /** Dibaca dari seberang ruang tunggu. */
  tv: "min-h-14 px-[1.5vw] text-[clamp(1.125rem,1.4vw,2.25rem)]",
} as const;

type Look = { variant?: keyof typeof variants; size?: keyof typeof sizes };

/** Dipakai juga oleh tautan yang tampil sebagai tombol. */
export function buttonClass({ variant = "utama", size = "md" }: Look = {}) {
  return `inline-flex items-center justify-center gap-2 rounded-kontrol font-semibold transition-colors duration-180 active:translate-y-px disabled:cursor-not-allowed disabled:not-aria-busy:opacity-55 aria-busy:cursor-progress ${variants[variant]} ${sizes[size]}`;
}

export function Button({
  variant,
  size,
  pending = false,
  disabled,
  className = "",
  type = "button",
  children,
  ...props
}: ComponentProps<"button"> & Look & { pending?: boolean }) {
  return (
    <button
      type={type}
      disabled={disabled || pending}
      aria-busy={pending || undefined}
      className={`${buttonClass({ variant, size })} ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}
