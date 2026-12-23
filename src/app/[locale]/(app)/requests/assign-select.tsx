"use client";

import { Check, Loader2, UserRound } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { useRouter } from "@/i18n/navigation";
import { assignRequest } from "./actions";
import type { AssigneeOption } from "./data";

/** Admin picks the responsible employee; saves immediately. */
export function AssignSelect({
  requestId,
  value,
  employees,
  compact = false,
}: {
  requestId: string;
  value: string | null;
  employees: AssigneeOption[];
  compact?: boolean;
}) {
  const t = useTranslations("requests");
  const router = useRouter();
  const [pending, start] = useTransition();
  const [state, setState] = useState<"idle" | "saved" | string>("idle");

  return (
    <div className="flex items-center gap-2">
      <span className="relative flex flex-1 items-center">
        <UserRound className="pointer-events-none absolute left-3 size-4 text-muted" />
        <select
          aria-label={t("assignTitle")}
          defaultValue={value ?? ""}
          disabled={pending}
          onChange={(e) => {
            const next = e.target.value;
            start(async () => {
              const res = await assignRequest(requestId, next);
              setState(res.ok ? "saved" : res.error);
              if (res.ok) router.refresh();
              setTimeout(() => setState("idle"), 1800);
            });
          }}
          className={`field-input ${compact ? "!py-1.5 text-sm" : ""}`}
          data-testid="assign-select"
        >
          <option value="">{t("noAssignee")}</option>
          {employees.map((e) => (
            <option key={e.id} value={e.id}>
              {e.fullName} — {e.position}
            </option>
          ))}
        </select>
      </span>
      <AnimatePresence mode="wait">
        {pending ? (
          <motion.span
            key="p"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            <Loader2 className="size-4 animate-spin text-muted" />
          </motion.span>
        ) : state === "saved" ? (
          <motion.span
            key="s"
            initial={{ scale: 0 }}
            animate={{ scale: 1 }}
            exit={{ opacity: 0 }}
            title={t("saved")}
          >
            <Check className="size-4 text-emerald-600" />
          </motion.span>
        ) : state !== "idle" ? (
          <motion.span
            key="e"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="text-xs text-red-600"
          >
            {t(`errors.${state}` as "errors.unknown")}
          </motion.span>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
