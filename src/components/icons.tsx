import type { SVGProps } from "react";

function Icon({ children, ...props }: SVGProps<SVGSVGElement>) {
  return (
    <svg
      viewBox="0 0 20 20"
      width="1.125em"
      height="1.125em"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className="shrink-0"
      {...props}
    >
      {children}
    </svg>
  );
}

/** Penuh atau garis tepi saja; ukurannya mengikuti huruf atau className. */
export const StarIcon = ({ filled = true, className }: { filled?: boolean; className?: string }) => (
  <Icon fill={filled ? "currentColor" : "none"} strokeWidth="1.5" className={className ?? "shrink-0"}>
    <path d="m10 2.2 2.4 4.9 5.4.8-3.9 3.8.9 5.4-4.8-2.6-4.8 2.6.9-5.4L2.2 7.9l5.4-.8z" />
  </Icon>
);

export const ClockIcon = () => (
  <Icon>
    <circle cx="10" cy="10" r="7.5" />
    <path d="M10 6v4l2.5 2" />
  </Icon>
);
export const CallIcon = () => (
  <Icon>
    <path d="M3 8v4h3l5 4V4L6 8H3Z" />
    <path d="M14 7.5a3.5 3.5 0 0 1 0 5" />
  </Icon>
);
export const ScissorsIcon = () => (
  <Icon>
    <circle cx="5" cy="5.5" r="2.25" />
    <circle cx="5" cy="14.5" r="2.25" />
    <path d="M7 7l10 7.5M7 13l10-7.5" />
  </Icon>
);
export const CheckIcon = () => (
  <Icon>
    <path d="M4 10.5l4 4 8-9" />
  </Icon>
);
export const AbsentIcon = () => (
  <Icon>
    <circle cx="10" cy="10" r="7.5" />
    <path d="M10 6v4.5M10 13.75v.01" />
  </Icon>
);
export const CrossIcon = () => (
  <Icon>
    <path d="M5 5l10 10M15 5L5 15" />
  </Icon>
);
export const ChevronIcon = () => (
  <Icon>
    <path d="M7.5 4.5L13 10l-5.5 5.5" />
  </Icon>
);
