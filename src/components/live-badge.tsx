import { formatClock } from "@/lib/format";
import type { LiveState } from "@/lib/live/connection";

type Props = { state: LiveState; serverTime: string; size?: "hp" | "tv" };

/** Selalu dipasang di atas bidang hijau atau kuning; warna mengikuti teks induknya. */
export function LiveBadge({ state, serverTime, size = "hp" }: Props) {
  const text = {
    live: "Langsung",
    polling: "Menyambung",
    offline: `Belum tersambung. Data terakhir pukul ${formatClock(serverTime)}.`,
  }[state];
  return (
    <span
      className={`inline-flex items-center gap-2 font-semibold ${size === "tv" ? "text-[clamp(1.125rem,1.3vw,1.75rem)]" : "text-sm"}`}
    >
      <span
        aria-hidden="true"
        className={`size-2.5 shrink-0 rounded-full border-2 border-current ${state === "live" ? "bg-current" : ""}`}
      />
      <span>{text}</span>
    </span>
  );
}
