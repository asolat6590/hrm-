import { useTranslations } from "next-intl";
import type { OfficeZone } from "@/db/schema";
import type { SeatRow } from "@/lib/office-data";
import { GeneratedBackdrop, ZONE_STYLE } from "./plan-parts";

/** Small read-only plan that highlights one seat (used on the check-in screen). */
export function MiniPlan({
  plan,
  zones,
  seats,
  highlightId,
}: {
  plan: { imageUrl: string | null; width: number; height: number };
  zones: OfficeZone[];
  seats: SeatRow[];
  highlightId?: string;
}) {
  const t = useTranslations("office");
  return (
    <div
      style={{ aspectRatio: `${plan.width} / ${plan.height}` }}
      className="@container relative w-full overflow-hidden rounded-2xl border border-soft bg-white/40 dark:bg-slate-900/40"
      data-testid="mini-plan"
    >
      {plan.imageUrl ? (
        // biome-ignore lint/performance/noImgElement: private picture served by our API
        <img
          src={plan.imageUrl}
          alt=""
          className="absolute inset-0 size-full object-fill"
        />
      ) : (
        <GeneratedBackdrop />
      )}
      {zones.map((z) => {
        const s = ZONE_STYLE[z.kind];
        return (
          <div
            key={z.id}
            style={{
              left: `${z.x * 100}%`,
              top: `${z.y * 100}%`,
              width: `${z.w * 100}%`,
              height: `${z.h * 100}%`,
            }}
            className={`absolute rounded-[0.6cqw] border p-[0.5cqw] text-[clamp(7px,1.3cqw,12px)] font-semibold ${s.box}`}
          >
            <span className="truncate rounded bg-white/80 px-0.5 dark:bg-slate-900/70">
              {z.label || t(`zones.${z.kind}`)}
            </span>
          </div>
        );
      })}
      {seats.map((s) => {
        const mine = s.id === highlightId;
        return (
          <span
            key={s.id}
            style={{ left: `${s.x * 100}%`, top: `${s.y * 100}%` }}
            className={`absolute grid -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full ${
              mine
                ? "z-10 aspect-square w-[6%] bg-brand-600 text-[clamp(8px,1.6cqw,14px)] font-bold text-white shadow-lg shadow-brand-600/40"
                : "aspect-square w-[2.6%] bg-slate-400/60"
            }`}
            data-testid={mine ? "my-seat" : undefined}
          >
            {mine && (
              <>
                <span className="absolute inset-0 animate-ping rounded-full bg-brand-500/50 motion-reduce:hidden" />
                {s.code}
              </>
            )}
          </span>
        );
      })}
    </div>
  );
}
