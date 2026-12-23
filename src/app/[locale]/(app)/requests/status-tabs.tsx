"use client";

import { motion } from "motion/react";
import { useTranslations } from "next-intl";
import { REQUEST_STATUSES, type RequestStatus } from "@/db/schema";
import { Link } from "@/i18n/navigation";

export function StatusTabs({
  active,
  counts,
  total,
}: {
  active: RequestStatus | "all";
  counts: Partial<Record<RequestStatus, number>>;
  total: number;
}) {
  const t = useTranslations("requests");
  const tabs = [
    { key: "all" as const, label: t("all"), n: total },
    ...REQUEST_STATUSES.map((s) => ({
      key: s,
      label: t(`statuses.${s}`),
      n: counts[s] ?? 0,
    })),
  ];
  return (
    <nav
      className="glass inline-flex max-w-full gap-1 overflow-x-auto rounded-2xl p-1 text-sm font-medium"
      aria-label={t("statusTitle")}
    >
      {tabs.map((tab) => {
        const on = tab.key === active;
        return (
          <Link
            key={tab.key}
            href={
              tab.key === "all"
                ? "/requests"
                : { pathname: "/requests", query: { status: tab.key } }
            }
            scroll={false}
            aria-current={on ? "page" : undefined}
            className={`relative flex items-center gap-2 whitespace-nowrap rounded-xl px-3.5 py-2 transition-colors ${on ? "text-white" : "hover:text-brand-600"}`}
          >
            {on && (
              <motion.span
                layoutId="request-tab"
                className="absolute inset-0 -z-10 rounded-xl bg-gradient-to-r from-brand-500 to-brand-700 shadow-md shadow-brand-600/30"
                transition={{ type: "spring", stiffness: 420, damping: 34 }}
              />
            )}
            {tab.label}
            <span
              className={`rounded-full px-1.5 text-xs tabular-nums ${on ? "bg-white/20" : "bg-black/5 dark:bg-white/10"}`}
            >
              {tab.n}
            </span>
          </Link>
        );
      })}
    </nav>
  );
}
