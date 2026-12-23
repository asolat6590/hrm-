import {
  Bath,
  Briefcase,
  Coffee,
  ConciergeBell,
  Headphones,
  LayoutGrid,
  type LucideIcon,
  Package,
  Server,
  Sofa,
  Square,
  Users,
} from "lucide-react";
import type { Status, ZoneKind } from "@/db/schema";

export const ZONE_STYLE: Record<ZoneKind, { box: string; icon: LucideIcon }> = {
  open_space: {
    box: "bg-slate-400/[0.06] border-slate-400/30 text-slate-500 dark:text-slate-300",
    icon: LayoutGrid,
  },
  reception: {
    box: "bg-sky-400/15 border-sky-500/40 text-sky-700 dark:text-sky-300",
    icon: ConciergeBell,
  },
  kitchen: {
    box: "bg-amber-400/15 border-amber-500/40 text-amber-700 dark:text-amber-300",
    icon: Coffee,
  },
  meeting: {
    box: "bg-violet-400/15 border-violet-500/40 text-violet-700 dark:text-violet-300",
    icon: Users,
  },
  restroom: {
    box: "bg-cyan-400/15 border-cyan-500/40 text-cyan-700 dark:text-cyan-300",
    icon: Bath,
  },
  director: {
    box: "bg-rose-400/15 border-rose-500/40 text-rose-700 dark:text-rose-300",
    icon: Briefcase,
  },
  lounge: {
    box: "bg-emerald-400/15 border-emerald-500/40 text-emerald-700 dark:text-emerald-300",
    icon: Sofa,
  },
  server: {
    box: "bg-zinc-400/20 border-zinc-500/40 text-zinc-700 dark:text-zinc-300",
    icon: Server,
  },
  storage: {
    box: "bg-stone-400/15 border-stone-500/40 text-stone-700 dark:text-stone-300",
    icon: Package,
  },
  quiet: {
    box: "bg-teal-400/15 border-teal-500/40 text-teal-700 dark:text-teal-300",
    icon: Headphones,
  },
  other: {
    box: "bg-gray-400/15 border-gray-500/40 text-gray-700 dark:text-gray-300",
    icon: Square,
  },
};

export const SEAT_STYLE: Record<Status | "free", string> = {
  in_office: "bg-status-in text-white ring-4 ring-status-in/30",
  out_of_office: "bg-status-out text-white ring-4 ring-status-out/30",
  off_work: "bg-status-off text-white ring-4 ring-status-off/25",
  free: "border-2 border-dashed border-slate-400 bg-white/90 text-slate-600 dark:bg-slate-800/90 dark:text-slate-200",
};

export function initials(name: string) {
  return name
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0])
    .join("")
    .toUpperCase();
}

/**
 * Drawn office (used when no picture is uploaded): floor, walls with an
 * entrance at the bottom-left, windows along the top wall. 1600×1000 units.
 */
export function GeneratedBackdrop() {
  return (
    <svg
      viewBox="0 0 1600 1000"
      preserveAspectRatio="none"
      className="absolute inset-0 size-full"
      aria-hidden
    >
      <defs>
        <pattern
          id="floor-grid"
          width="50"
          height="50"
          patternUnits="userSpaceOnUse"
        >
          <path
            d="M50 0H0V50"
            fill="none"
            stroke="currentColor"
            strokeOpacity="0.07"
            strokeWidth="1.5"
          />
        </pattern>
      </defs>
      <rect
        x="0"
        y="0"
        width="1600"
        height="1000"
        className="fill-white dark:fill-slate-900"
        opacity="0.55"
      />
      <rect
        x="0"
        y="0"
        width="1600"
        height="1000"
        fill="url(#floor-grid)"
        className="text-slate-500"
      />
      {/* walls with the entrance gap at the bottom-left */}
      <path
        d="M 230 985 L 15 985 L 15 15 L 1585 15 L 1585 985 L 380 985"
        fill="none"
        className="stroke-slate-500 dark:stroke-slate-400"
        strokeWidth="12"
        strokeLinejoin="round"
      />
      {/* entrance door swing */}
      <path
        d="M 230 985 A 150 150 0 0 0 380 835"
        fill="none"
        className="stroke-slate-400"
        strokeWidth="3"
        strokeDasharray="8 8"
      />
      {/* windows */}
      {[300, 620, 940, 1260].map((x) => (
        <rect
          key={x}
          x={x}
          y="9"
          width="180"
          height="12"
          rx="3"
          className="fill-sky-300 dark:fill-sky-500"
          opacity="0.8"
        />
      ))}
    </svg>
  );
}
