"use client";

import { Loader2 } from "lucide-react";
import { motion } from "motion/react";
import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import type { RequestStatus } from "@/db/schema";
import { useRouter } from "@/i18n/navigation";
import { setRequestStatus } from "./actions";

export function StatusButtons({
  requestId,
  current,
  options,
}: {
  requestId: string;
  current: RequestStatus;
  options: RequestStatus[];
}) {
  const t = useTranslations("requests");
  const router = useRouter();
  const [pending, start] = useTransition();
  const [target, setTarget] = useState<RequestStatus | null>(null);
  const [error, setError] = useState<string | null>(null);

  return (
    <div>
      <div className="glass inline-flex flex-wrap gap-1 rounded-2xl p-1 text-sm font-medium">
        {options.map((s) => {
          const on = s === current;
          return (
            <button
              key={s}
              type="button"
              disabled={pending || on}
              aria-pressed={on}
              onClick={() => {
                setTarget(s);
                setError(null);
                start(async () => {
                  const res = await setRequestStatus(requestId, s);
                  if (res.ok) router.refresh();
                  else setError(t(`errors.${res.error}`));
                });
              }}
              className={`relative flex items-center gap-1.5 rounded-xl px-3.5 py-2 transition-colors ${on ? "text-white" : "hover:text-brand-600"}`}
            >
              {on && (
                <motion.span
                  layoutId={`status-${requestId}`}
                  className="absolute inset-0 -z-10 rounded-xl bg-gradient-to-r from-brand-500 to-brand-700"
                  transition={{ type: "spring", stiffness: 420, damping: 34 }}
                />
              )}
              {pending && target === s && (
                <Loader2 className="size-3.5 animate-spin" />
              )}
              {t(`statuses.${s}`)}
            </button>
          );
        })}
      </div>
      {error && (
        <p role="alert" className="mt-2 text-sm text-red-600 dark:text-red-400">
          {error}
        </p>
      )}
    </div>
  );
}
