"use client";

import { CalendarRange, Download, Eye, Loader2 } from "lucide-react";
import { motion } from "motion/react";
import { useLocale, useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { Field } from "@/components/field";
import { useRouter } from "@/i18n/navigation";
import { type PeriodError, parsePeriod } from "@/lib/reports/period";

type Preset = { key: string; from: string; to: string };

export function PeriodForm({
  from: initialFrom,
  to: initialTo,
  presets,
}: {
  from: string;
  to: string;
  presets: Preset[];
}) {
  const t = useTranslations("reports");
  const locale = useLocale();
  const router = useRouter();
  const [from, setFrom] = useState(initialFrom);
  const [to, setTo] = useState(initialTo);
  const [error, setError] = useState<PeriodError | null>(null);
  const [downloading, setDownloading] = useState(false);
  const [pending, start] = useTransition();

  const check = (f = from, tt = to) => {
    const p = parsePeriod(f, tt);
    setError(p.ok ? null : p.error);
    return p.ok;
  };

  const show = (f = from, tt = to) => {
    if (!check(f, tt)) return;
    start(() => router.push(`/reports?from=${f}&to=${tt}`));
  };

  async function download() {
    if (!check()) return;
    setDownloading(true);
    try {
      const url = `/api/reports/attendance?from=${from}&to=${to}&lang=${locale}`;
      const res = await fetch(url);
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        setError((body.error as PeriodError) ?? "bad_date");
        return;
      }
      const blob = await res.blob();
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `office-crm_${from}_${to}.xlsx`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
    } finally {
      setDownloading(false);
    }
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        show();
      }}
      className="glass space-y-5 rounded-3xl p-5 sm:p-6"
    >
      <div className="flex flex-wrap gap-2">
        {presets.map((p) => {
          const active = p.from === from && p.to === to;
          return (
            <button
              key={p.key}
              type="button"
              onClick={() => {
                setFrom(p.from);
                setTo(p.to);
                show(p.from, p.to);
              }}
              className={`rounded-full px-3.5 py-1.5 text-sm font-medium transition ${
                active
                  ? "bg-brand-600 text-white shadow-md shadow-brand-600/25"
                  : "bg-black/5 hover:bg-black/10 dark:bg-white/10 dark:hover:bg-white/15"
              }`}
            >
              {t(`presets.${p.key}`)}
            </button>
          );
        })}
      </div>

      <div className="flex flex-wrap items-end gap-4">
        <Field label={t("from")}>
          <input
            type="date"
            value={from}
            max={to}
            onChange={(e) => setFrom(e.target.value)}
            className="field-input !pl-3"
            data-testid="report-from"
            required
          />
        </Field>
        <Field label={t("to")}>
          <input
            type="date"
            value={to}
            min={from}
            onChange={(e) => setTo(e.target.value)}
            className="field-input !pl-3"
            data-testid="report-to"
            required
          />
        </Field>
        <button
          type="submit"
          disabled={pending}
          className="inline-flex items-center gap-2 rounded-2xl border border-soft px-4 py-2.5 font-semibold transition hover:bg-black/5 dark:hover:bg-white/10"
        >
          {pending ? (
            <Loader2 className="size-4 animate-spin" />
          ) : (
            <Eye className="size-4" />
          )}
          {t("show")}
        </button>
        <motion.button
          type="button"
          onClick={download}
          disabled={downloading}
          whileHover={{ scale: 1.02 }}
          whileTap={{ scale: 0.97 }}
          className="inline-flex items-center gap-2 rounded-2xl bg-gradient-to-r from-emerald-500 to-emerald-700 px-5 py-2.5 font-semibold text-white shadow-lg shadow-emerald-600/25 disabled:opacity-60"
          data-testid="download-excel"
        >
          {downloading ? (
            <Loader2 className="size-4 animate-spin" />
          ) : (
            <Download className="size-4" />
          )}
          {t("download")}
        </motion.button>
      </div>

      {error && (
        <p
          role="alert"
          className="flex items-center gap-2 text-sm text-red-600 dark:text-red-400"
        >
          <CalendarRange className="size-4" />
          {t(`errors.${error}`)}
        </p>
      )}
    </form>
  );
}
