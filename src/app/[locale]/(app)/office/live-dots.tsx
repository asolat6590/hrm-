"use client";

import { useQuery } from "@tanstack/react-query";
import { useFormatter, useTranslations } from "next-intl";
import type { ReactNode } from "react";
import type { OfficePerson, OfficeSpot } from "@/lib/office-place";

const COLORS = [
  "bg-emerald-500",
  "bg-blue-600",
  "bg-fuchsia-600",
  "bg-orange-500",
  "bg-cyan-500",
  "bg-red-600",
  "bg-violet-600",
  "bg-lime-500",
  "bg-pink-500",
  "bg-yellow-500",
];
const colorOf = (p: OfficePerson) =>
  COLORS[Math.max(0, p.colorIndex) % COLORS.length];

/**
 * Coloured dots over a plan (`children`), refreshed every 3 seconds.
 * Hover, keyboard focus or a tap shows name, seat or zone and the last mark.
 */
export function LiveDots({
  initial,
  children,
}: {
  initial: OfficePerson[];
  children: ReactNode;
}) {
  const t = useTranslations("officeLive");
  const { data, isError } = useQuery({
    queryKey: ["office-live"],
    queryFn: async (): Promise<{ people: OfficePerson[] }> => {
      const res = await fetch("/api/office/live", { cache: "no-store" });
      if (!res.ok) throw new Error(String(res.status));
      return res.json();
    },
    initialData: { people: initial },
    refetchInterval: 3000,
    retry: false,
  });
  const placed = data.people.filter((p) => p.point);
  const unplaced = data.people.filter((p) => !p.point);

  return (
    <div className="mx-auto max-w-2xl" data-testid="office-live">
      <div className="relative">
        {children}
        {placed.map((p) => (
          <Dot key={p.employeeId} person={p} />
        ))}
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted">
        <span data-testid="office-live-count">
          {t("inOffice", { count: data.people.length })}
        </span>
        {unplaced.length > 0 && (
          <span>
            {t("noPlace", {
              names: unplaced.map((p) => p.fullName).join(", "),
            })}
          </span>
        )}
        {isError && (
          <span role="status" className="text-amber-700 dark:text-amber-400">
            {t("offline")}
          </span>
        )}
      </div>
    </div>
  );
}

function Dot({ person }: { person: OfficePerson }) {
  const t = useTranslations("officeLive");
  const to = useTranslations("office");
  const format = useFormatter();
  const { x, y } = person.point ?? { x: 0, y: 0 };

  const spotText = (s: OfficeSpot) => {
    if (s.type === "seat") {
      return `${to("seat", { code: s.code })}${s.pcCode ? ` · ${s.pcCode}` : ""}`;
    }
    if (s.type === "zone") return s.label || to(`zones.${s.kind}`);
    return t("unknownPlace");
  };
  const place = spotText(person.spot);
  const mark = t("lastMark", {
    time: format.dateTime(new Date(person.lastMarkAt), {
      hour: "2-digit",
      minute: "2-digit",
    }),
  });

  // Keep the hint inside the card near the plan's edges.
  const vertical = y < 0.35 ? "top-full mt-1" : "bottom-full mb-1";
  const horizontal =
    x < 0.25 ? "left-0" : x > 0.75 ? "right-0" : "left-1/2 -translate-x-1/2";

  return (
    <button
      type="button"
      aria-label={`${person.fullName}. ${place}. ${mark}`}
      style={{ left: `${x * 100}%`, top: `${y * 100}%` }}
      className="group absolute z-20 grid size-7 -translate-x-1/2 -translate-y-1/2 cursor-default place-items-center rounded-full outline-none transition-[left,top] duration-[2900ms] ease-linear hover:z-30 focus:z-30 motion-reduce:transition-none"
      data-testid="office-dot"
    >
      <span
        className={`size-4 rounded-full border-2 border-white shadow-md transition-transform group-hover:scale-125 group-focus-visible:ring-2 group-focus-visible:ring-brand-500 ${colorOf(person)}`}
      />
      <span
        aria-hidden="true"
        className={`pointer-events-none invisible absolute w-max max-w-56 rounded-xl bg-slate-900 px-3 py-2 text-left text-xs text-white opacity-0 shadow-xl transition-opacity group-hover:visible group-hover:opacity-100 group-focus:visible group-focus:opacity-100 ${vertical} ${horizontal}`}
        data-testid="office-dot-hint"
      >
        <span className="block text-sm font-semibold">{person.fullName}</span>
        <span className="block">{place}</span>
        <span className="block text-slate-300">{mark}</span>
      </span>
    </button>
  );
}
