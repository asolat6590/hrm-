"use client";

import { MapPin, MapPinOff } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";

type State = "idle" | "sending" | "denied" | "unsupported";

/**
 * Phone geolocation → the shared intake POST /api/positions.
 * Mounted only while the employee is "Вне офиса" (between check-in and end of
 * day). Sends the first point right away, then once per interval.
 * The browser asks the employee for permission; nothing is sent without it.
 */
export function LocationReporter({
  employeeId,
  intervalMinutes,
}: {
  employeeId: string;
  intervalMinutes: number;
}) {
  const t = useTranslations("map.phone");
  const [state, setState] = useState<State>("idle");
  const lastSent = useRef(0);

  useEffect(() => {
    if (!("geolocation" in navigator)) {
      setState("unsupported");
      return;
    }
    const every = Math.max(1, intervalMinutes) * 60_000;
    const id = navigator.geolocation.watchPosition(
      (pos) => {
        setState("sending");
        if (Date.now() - lastSent.current < every) return;
        lastSent.current = Date.now();
        fetch("/api/positions", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            positions: [
              {
                employeeId,
                kind: "outdoor",
                lat: pos.coords.latitude,
                lng: pos.coords.longitude,
                accuracy: Math.round(pos.coords.accuracy),
                recordedAt: new Date(pos.timestamp).toISOString(),
              },
            ],
          }),
        }).catch(() => {
          lastSent.current = 0; // try again with the next point
        });
      },
      (err) => setState(err.code === err.PERMISSION_DENIED ? "denied" : "idle"),
      { enableHighAccuracy: true, maximumAge: 30_000, timeout: 30_000 },
    );
    return () => navigator.geolocation.clearWatch(id);
  }, [employeeId, intervalMinutes]);

  if (state === "idle") return null;
  const ok = state === "sending";
  const Icon = ok ? MapPin : MapPinOff;
  return (
    <span
      className={`hidden items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium sm:inline-flex ${ok ? "bg-status-out/15 text-amber-700 dark:text-amber-300" : "bg-slate-500/15 text-muted"}`}
      title={t(state)}
      data-testid="location-reporter"
    >
      <Icon className="size-3.5" />
      {t(state)}
    </span>
  );
}
