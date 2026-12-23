"use client";

import { LocateFixed, Smartphone } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { ageSeconds } from "@/components/use-live-positions";
import type { TrackedPerson } from "@/lib/positions-schema";
import { distanceM } from "@/lib/simulation";

/** The phone reports every 10 s; longer silence = no signal. */
const LOST_AFTER_S = 45;

function trackKm(track: TrackedPerson["track"]) {
  let m = 0;
  for (let i = 1; i < track.length; i++) {
    const [aLng, aLat] = track[i - 1];
    const [bLng, bLat] = track[i];
    m += distanceM({ lat: aLat, lng: aLng }, { lat: bLat, lng: bLng });
  }
  return m / 1000;
}

/** People followed by phone: online or not, path length, "follow" button. */
export function TrackedPanel({
  people,
  serverTime,
  follow,
  onFollow,
}: {
  people: TrackedPerson[];
  serverTime: string;
  follow: string | null;
  onFollow: (id: string | null) => void;
}) {
  const t = useTranslations("map.tracker");
  const format = useFormatter();
  const time = (iso: string) =>
    format.dateTime(new Date(iso), { hour: "2-digit", minute: "2-digit" });

  return (
    <section className="glass rounded-3xl p-5" data-testid="tracked-panel">
      <h2 className="mb-3 flex items-center gap-2 font-bold">
        <Smartphone className="size-4 text-blue-600" />
        {t("title")}
      </h2>
      <ul className="space-y-4">
        {people.map((p) => {
          const working = p.status !== "off_work";
          const age = p.lastPointAt
            ? ageSeconds(p.lastPointAt, serverTime)
            : null;
          const online = working && age !== null && age <= LOST_AFTER_S;
          let status: string;
          if (!working) {
            status = p.checkOutAt
              ? t("finished", { time: time(p.checkOutAt) })
              : t("notStarted");
          } else if (!p.lastPointAt || age === null) {
            status = t("waitingPhone", {
              time: p.checkInAt ? time(p.checkInAt) : "—",
            });
          } else {
            status = online
              ? t("onlineAgo", { seconds: age })
              : t("lost", { time: time(p.lastPointAt) });
          }
          const on = follow === p.employeeId;
          return (
            <li key={p.employeeId} className="space-y-1 text-sm">
              <p className="font-semibold">{p.fullName}</p>
              <p className="flex items-center gap-1.5 text-muted">
                <span
                  className={`size-2 shrink-0 rounded-full ${online ? "bg-emerald-500" : "bg-slate-400"}`}
                />
                {status}
              </p>
              {online && p.accuracy != null && (
                <p className="text-xs text-muted">
                  {t("accuracy", { m: Math.round(p.accuracy) })}
                </p>
              )}
              {p.checkInAt && p.track.length > 0 && (
                <p className="text-xs text-muted">
                  {t("since", {
                    time: time(p.checkInAt),
                    km: format.number(trackKm(p.track), {
                      maximumFractionDigits: 1,
                    }),
                  })}
                </p>
              )}
              {working && p.lastPointAt && (
                <button
                  type="button"
                  aria-pressed={on}
                  onClick={() => onFollow(on ? null : p.employeeId)}
                  className={`mt-1 inline-flex items-center gap-2 rounded-xl px-3 py-1.5 font-semibold transition ${
                    on
                      ? "bg-blue-600 text-white"
                      : "bg-blue-500/10 text-blue-700 hover:bg-blue-500/20 dark:text-blue-300"
                  }`}
                  data-testid="follow-button"
                >
                  <LocateFixed className="size-4" />
                  {on ? t("following") : t("follow")}
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
