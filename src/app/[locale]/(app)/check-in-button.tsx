"use client";

import { AlertTriangle, Loader2, LogIn } from "lucide-react";
import { motion } from "motion/react";
import { useFormatter, useTranslations } from "next-intl";
import { useEffect, useState, useTransition } from "react";
import { useRouter } from "@/i18n/navigation";
import { calcLateness, type WorkRules } from "@/lib/attendance";
import { checkIn } from "./attendance-actions";

/** Big "Я пришёл" button with a live Tashkent clock and a late warning. */
export function CheckInButton({
  rules,
  cameToday = false,
}: {
  rules: WorkRules;
  /** Already came today: lateness counts only for the first check-in. */
  cameToday?: boolean;
}) {
  const t = useTranslations("attendance");
  const format = useFormatter();
  const router = useRouter();
  const [now, setNow] = useState<Date | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  useEffect(() => {
    setNow(new Date());
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);

  const late = now && !cameToday ? calcLateness(now, rules) : null;

  return (
    <div className="space-y-4">
      <p
        className="text-5xl font-bold tabular-nums tracking-tight sm:text-6xl"
        suppressHydrationWarning
      >
        {now
          ? format.dateTime(now, {
              hour: "2-digit",
              minute: "2-digit",
              second: "2-digit",
            })
          : "--:--:--"}
      </p>

      {late?.isLate && (
        <p
          className="flex items-center gap-2 rounded-2xl bg-amber-500/15 px-4 py-2.5 text-sm font-medium text-amber-800 dark:text-amber-200"
          data-testid="late-warning"
        >
          <AlertTriangle className="size-4 shrink-0" />
          {t("lateWarning", { minutes: late.lateMinutes })}
        </p>
      )}

      <motion.button
        type="button"
        disabled={pending}
        whileHover={{ scale: 1.03 }}
        whileTap={{ scale: 0.97 }}
        onClick={() => {
          setError(null);
          start(async () => {
            const res = await checkIn();
            if (!res.ok) {
              setError(t(`errors.${res.error}`));
              return;
            }
            router.refresh();
          });
        }}
        className="inline-flex w-full items-center justify-center gap-3 rounded-3xl bg-gradient-to-r from-status-in to-emerald-600 px-8 py-5 text-xl font-bold text-white shadow-xl shadow-emerald-600/30 disabled:opacity-60 sm:w-auto"
        data-testid="check-in"
      >
        {pending ? (
          <Loader2 className="size-6 animate-spin" />
        ) : (
          <LogIn className="size-6" />
        )}
        {t("checkIn")}
      </motion.button>

      {error && (
        <p role="alert" className="text-sm text-red-600 dark:text-red-400">
          {error}
        </p>
      )}
    </div>
  );
}
