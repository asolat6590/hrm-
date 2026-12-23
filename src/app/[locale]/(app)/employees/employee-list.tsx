"use client";

import { Armchair, AtSign, Pencil, Search } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useTranslations } from "next-intl";
import { useDeferredValue, useState } from "react";
import { Avatar } from "@/components/avatar";
import { StatusBadge } from "@/components/status-badge";
import { Link } from "@/i18n/navigation";
import type { EmployeeRow } from "./data";

export function EmployeeList({
  rows,
  isAdmin,
}: {
  rows: EmployeeRow[];
  isAdmin: boolean;
}) {
  const t = useTranslations("employees");
  const tc = useTranslations("common");
  const to = useTranslations("office");
  const [query, setQuery] = useState("");
  const q = useDeferredValue(query).trim().toLowerCase();
  const shown = q
    ? rows.filter((r) =>
        [r.fullName, r.position, r.username ?? ""].some((v) =>
          v.toLowerCase().includes(q),
        ),
      )
    : rows;

  return (
    <div className="space-y-4">
      <label className="group relative flex max-w-md items-center">
        <Search className="pointer-events-none absolute left-3 size-4 text-muted group-focus-within:text-brand-600" />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t("search")}
          aria-label={t("search")}
          className="field-input glass"
        />
      </label>

      <motion.ul layout className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <AnimatePresence mode="popLayout">
          {shown.map((r, i) => (
            <motion.li
              key={r.id}
              layout
              initial={{ opacity: 0, y: 20, scale: 0.97 }}
              animate={{
                opacity: 1,
                y: 0,
                scale: 1,
                transition: { delay: i * 0.05, duration: 0.4 },
              }}
              exit={{ opacity: 0, scale: 0.95, transition: { duration: 0.2 } }}
              whileHover={{ y: -4 }}
              className="glass group relative rounded-3xl p-5 shadow-sm transition-shadow hover:shadow-xl hover:shadow-brand-600/10"
              data-testid="employee-card"
            >
              <div className="flex items-start gap-3">
                <Avatar name={r.fullName} />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">{r.fullName}</p>
                  <p className="truncate text-sm text-muted">{r.position}</p>
                </div>
                {isAdmin && (
                  <Link
                    href={`/employees/${r.id}/edit`}
                    aria-label={`${t("edit")}: ${r.fullName}`}
                    className="rounded-xl p-2 text-muted opacity-70 transition hover:bg-brand-500/10 hover:text-brand-600 group-hover:opacity-100"
                  >
                    <Pencil className="size-4" />
                  </Link>
                )}
              </div>
              <div className="mt-4 flex flex-wrap items-center gap-2 text-xs">
                <StatusBadge status={r.status} />
                {r.role === "admin" && (
                  <span className="rounded-full bg-brand-500/12 px-2.5 py-0.5 font-medium text-brand-700 dark:text-brand-100">
                    {tc("roles.admin")}
                  </span>
                )}
              </div>
              <dl className="mt-4 space-y-1.5 border-t border-soft pt-3 text-sm">
                <div className="flex items-center gap-2 text-muted">
                  <AtSign className="size-3.5" />
                  <dd className="font-mono text-[var(--fg)]">{r.username}</dd>
                </div>
                <div className="flex items-center gap-2 text-muted">
                  <Armchair className="size-3.5" />
                  <dt className="sr-only">{t("workplace")}</dt>
                  <dd className={r.workplaceCode ? "text-[var(--fg)]" : ""}>
                    {r.workplaceCode
                      ? `${to("seat", { code: r.workplaceCode })}${r.workplacePc ? ` · ${r.workplacePc}` : ""}`
                      : t("noWorkplace")}
                  </dd>
                </div>
              </dl>
            </motion.li>
          ))}
        </AnimatePresence>
      </motion.ul>

      {shown.length === 0 && (
        <p className="py-10 text-center text-muted">{t("empty")}</p>
      )}
    </div>
  );
}
