"use client";

import { Loader2, LogOut } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { useRouter } from "@/i18n/navigation";
import { finishWork } from "./attendance-actions";

/** "Закончить работу" with a confirm step, so it is not pressed by accident. */
export function FinishWorkButton() {
  const t = useTranslations("attendance");
  const router = useRouter();
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  function finish() {
    setError(null);
    start(async () => {
      const res = await finishWork();
      if (!res.ok) {
        setError(t(`errors.${res.error}`));
        setConfirm(false);
        return;
      }
      router.refresh();
    });
  }

  return (
    <div className="space-y-2">
      <AnimatePresence mode="wait" initial={false}>
        {confirm ? (
          <motion.div
            key="confirm"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            className="flex flex-wrap items-center gap-2 rounded-2xl bg-rose-500/10 px-4 py-3 text-sm"
          >
            <span className="font-medium">{t("finishConfirm")}</span>
            <button
              type="button"
              disabled={pending}
              onClick={finish}
              className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-3 py-1.5 font-semibold text-white disabled:opacity-60"
              data-testid="finish-confirm"
            >
              {pending && <Loader2 className="size-4 animate-spin" />}
              {t("finishYes")}
            </button>
            <button
              type="button"
              onClick={() => setConfirm(false)}
              className="rounded-xl px-3 py-1.5 font-medium text-muted hover:text-[var(--fg)]"
            >
              {t("cancel")}
            </button>
          </motion.div>
        ) : (
          <motion.button
            key="ask"
            type="button"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            onClick={() => setConfirm(true)}
            className="inline-flex items-center gap-2 rounded-2xl border border-rose-500/40 px-4 py-2.5 font-semibold text-rose-600 transition hover:bg-rose-500/10 dark:text-rose-400"
            data-testid="finish-work"
          >
            <LogOut className="size-4" />
            {t("finish")}
          </motion.button>
        )}
      </AnimatePresence>
      {error && (
        <p role="alert" className="text-sm text-red-600 dark:text-red-400">
          {error}
        </p>
      )}
    </div>
  );
}
