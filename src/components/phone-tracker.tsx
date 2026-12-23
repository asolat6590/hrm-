"use client";

import { LocateFixed, LocateOff } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { useRouter } from "@/i18n/navigation";

/** The phone reports its place once per this interval, moving or not. */
const SEND_EVERY_MS = 10_000;

type State =
  "waiting" | "sending" | "denied" | "noSignal" | "offline" | "insecure";

/**
 * For the employee followed by phone. Mounted from "Я пришёл" to "Закончить
 * работу" and always visible, so the person knows the location is being sent.
 * The browser asks for permission; without it nothing is sent.
 */
export function PhoneTracker({ employeeId }: { employeeId: string }) {
  const t = useTranslations("map.tracker");
  const router = useRouter();
  const [state, setState] = useState<State>("waiting");

  useEffect(() => {
    // Phones give the location only to HTTPS pages.
    if (!window.isSecureContext || !("geolocation" in navigator)) {
      setState("insecure");
      return;
    }
    let stopped = false;
    let busy = false;
    let latest: { pos: GeolocationPosition; at: number } | null = null;
    const options: PositionOptions = {
      enableHighAccuracy: true,
      maximumAge: 0,
      timeout: 20_000,
    };

    const send = async (pos: GeolocationPosition) => {
      if (stopped || busy) return;
      busy = true;
      try {
        const res = await fetch("/api/positions", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            positions: [
              {
                employeeId,
                kind: "outdoor",
                lat: pos.coords.latitude,
                lng: pos.coords.longitude,
                accuracy: Math.min(100_000, Math.round(pos.coords.accuracy)),
              },
            ],
          }),
        });
        const body = res.ok ? await res.json() : null;
        if (stopped) return;
        if (body?.accepted === 1) {
          setState("sending");
        } else if (res.status === 401 || body) {
          // Signed out, or the work day was ended elsewhere: stop at once.
          stop();
          router.refresh();
        } else setState("offline");
      } catch {
        if (!stopped) setState("offline");
      } finally {
        busy = false;
      }
    };
    const fail = (err: GeolocationPositionError) => {
      if (!stopped)
        setState(err.code === err.PERMISSION_DENIED ? "denied" : "noSignal");
    };

    // The phone may update its place every second: remember the newest one,
    // send the first at once and then one per interval.
    const watch = navigator.geolocation.watchPosition(
      (pos) => {
        const first = latest === null;
        latest = { pos, at: Date.now() };
        if (first) void send(pos);
      },
      fail,
      options,
    );
    const timer = setInterval(() => {
      if (latest && Date.now() - latest.at < SEND_EVERY_MS)
        void send(latest.pos);
      // Standing still: phones stay silent, so ask for the place again.
      else navigator.geolocation.getCurrentPosition(send, fail, options);
    }, SEND_EVERY_MS);

    // Phones pause a page when the screen turns off, so keep it on.
    let lock: WakeLockSentinel | undefined;
    const keepAwake = async () => {
      if (document.visibilityState !== "visible" || !("wakeLock" in navigator))
        return;
      try {
        const next = await navigator.wakeLock.request("screen");
        if (stopped) await next.release();
        else lock = next;
      } catch {
        // Battery saver may refuse; tracking still works while the screen is on.
      }
    };
    void keepAwake();
    document.addEventListener("visibilitychange", keepAwake);

    function stop() {
      stopped = true;
      navigator.geolocation.clearWatch(watch);
      clearInterval(timer);
      document.removeEventListener("visibilitychange", keepAwake);
      void lock?.release().catch(() => {});
    }
    return stop;
  }, [employeeId, router]);

  const good = state === "sending" || state === "waiting";
  const Icon = good ? LocateFixed : LocateOff;
  return (
    <div
      role="status"
      className={`mb-6 flex items-start gap-3 rounded-2xl px-4 py-3 text-sm ${
        good
          ? "bg-blue-500/10 text-blue-800 dark:text-blue-200"
          : "bg-red-500/10 text-red-700 dark:text-red-300"
      }`}
      data-testid="phone-tracker"
      data-state={state}
    >
      <Icon className="mt-0.5 size-5 shrink-0" />
      <div>
        <p className="font-semibold">{t(`states.${state}`)}</p>
        <p>{good ? t("keepOpen") : t(`help.${state}`)}</p>
      </div>
    </div>
  );
}
