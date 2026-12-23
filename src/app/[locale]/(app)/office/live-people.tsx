"use client";

import { useTranslations } from "next-intl";
import { useLivePositions } from "@/components/use-live-positions";
import { initials } from "./plan-parts";

/**
 * People in the office as they move (positions from /api/positions).
 * Moves are animated over one 3-second tick; no animation with reduced motion.
 */
export function LivePeople({ highlight }: { highlight?: Set<string> }) {
  const t = useTranslations("office");
  const { data } = useLivePositions();
  const people = (data?.positions ?? []).filter(
    (p) => p.kind === "indoor" && p.x != null && p.y != null,
  );

  return (
    <>
      {people.map((p) => {
        const lit = highlight?.has(p.employeeId);
        return (
          <div
            key={p.employeeId}
            style={{
              left: `${(p.x as number) * 100}%`,
              top: `${(p.y as number) * 100}%`,
            }}
            className={`pointer-events-none absolute z-20 flex -translate-x-1/2 -translate-y-1/2 flex-col items-center transition-[left,top] duration-[2900ms] ease-linear motion-reduce:transition-none ${lit ? "scale-125" : ""}`}
            data-testid="live-person"
            title={p.fullName}
          >
            <span className="relative grid aspect-square w-[max(24px,2.8cqw)] place-items-center rounded-full border-2 border-white bg-gradient-to-br from-emerald-400 to-emerald-600 text-[clamp(8px,0.95cqw,13px)] font-bold text-white shadow-lg shadow-emerald-900/30">
              <span className="absolute inset-0 animate-ping rounded-full bg-emerald-400/40 [animation-duration:2.5s] motion-reduce:hidden" />
              {initials(p.fullName)}
            </span>
            <span className="mt-0.5 whitespace-nowrap rounded bg-black/60 px-1 text-[clamp(7px,0.8cqw,11px)] font-semibold text-white">
              {p.fullName.split(" ")[0]}
            </span>
          </div>
        );
      })}
      {people.length > 0 && (
        <span className="pointer-events-none absolute bottom-[1.2cqw] right-[1.2cqw] z-20 flex items-center gap-1.5 rounded-full bg-black/60 px-2.5 py-1 text-[clamp(9px,0.9cqw,12px)] font-semibold text-white">
          <span className="size-2 animate-pulse rounded-full bg-emerald-400" />
          {t("liveCount", { count: people.length })}
        </span>
      )}
    </>
  );
}
