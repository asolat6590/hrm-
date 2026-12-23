"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, Play, Square } from "lucide-react";
import { motion } from "motion/react";
import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import {
  setSimulator,
  simulatorStatus,
} from "@/app/[locale]/(app)/simulator-actions";

/**
 * Admin switch for the movement simulator. Same program as `pnpm sim`:
 * the state is re-read every 10 s, so a command typed in the terminal shows
 * up here too.
 */
export function SimulatorToggle({ initial }: { initial: boolean }) {
  const t = useTranslations("simulator");
  const client = useQueryClient();
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const { data: running = initial } = useQuery({
    queryKey: ["simulator"],
    queryFn: async () => {
      const res = await simulatorStatus();
      return res.ok ? res.running : initial;
    },
    initialData: initial,
    refetchInterval: 10_000,
  });

  function toggle() {
    setError(null);
    start(async () => {
      const res = await setSimulator(!running);
      if (!res.ok) {
        setError(t(`errors.${res.error}`));
        return;
      }
      client.setQueryData(["simulator"], res.running);
      client.invalidateQueries({ queryKey: ["positions"] });
    });
  }

  return (
    <div
      className="glass flex flex-wrap items-center gap-3 rounded-2xl px-4 py-2.5"
      data-testid="simulator-toggle"
    >
      <span className="relative flex size-2.5">
        {running && (
          <span className="absolute inset-0 animate-ping rounded-full bg-emerald-400 motion-reduce:hidden" />
        )}
        <span
          className={`relative size-2.5 rounded-full ${running ? "bg-emerald-500" : "bg-slate-400"}`}
        />
      </span>
      <span className="text-sm font-medium" data-testid="simulator-state">
        {running ? t("on") : t("off")}
      </span>
      <motion.button
        type="button"
        disabled={pending}
        onClick={toggle}
        whileTap={{ scale: 0.96 }}
        className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-sm font-semibold transition disabled:opacity-60 ${
          running
            ? "border border-rose-500/40 text-rose-600 hover:bg-rose-500/10 dark:text-rose-400"
            : "bg-gradient-to-r from-emerald-500 to-emerald-600 text-white shadow-md shadow-emerald-600/25"
        }`}
        data-testid="simulator-button"
      >
        {pending ? (
          <Loader2 className="size-4 animate-spin" />
        ) : running ? (
          <Square className="size-3.5 fill-current" />
        ) : (
          <Play className="size-3.5 fill-current" />
        )}
        {pending
          ? running
            ? t("stopping")
            : t("starting")
          : running
            ? t("stop")
            : t("start")}
      </motion.button>
      {error && (
        <p
          role="alert"
          className="w-full text-xs text-red-600 dark:text-red-400"
        >
          {error}
        </p>
      )}
    </div>
  );
}
