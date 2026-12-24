import type { ReactNode } from "react";
import type { TicketStatus } from "@/lib/queue/types";
import { AbsentIcon, CallIcon, CheckIcon, ClockIcon, CrossIcon, ScissorsIcon } from "./icons";

const styles: Record<TicketStatus, { label: string; icon: ReactNode; className: string }> = {
  waiting: { label: "Menunggu", icon: <ClockIcon />, className: "border-tepi bg-garis text-tinta" },
  called: { label: "Dipanggil", icon: <CallIcon />, className: "border-kok bg-kok text-tinta" },
  serving: { label: "Dilayani", icon: <ScissorsIcon />, className: "border-biru bg-biru text-garis" },
  done: { label: "Selesai", icon: <CheckIcon />, className: "border-transparent text-redup" },
  skipped: { label: "Terlewat", icon: <AbsentIcon />, className: "border-merah bg-garis text-merah" },
  cancelled: { label: "Batal", icon: <CrossIcon />, className: "border-transparent text-redup line-through" },
};

export function StatusPill({ status }: { status: TicketStatus }) {
  const { label, icon, className } = styles[status];
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-sm font-semibold whitespace-nowrap ${className}`}
    >
      {icon}
      {label}
    </span>
  );
}
