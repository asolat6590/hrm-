import { FileSpreadsheet } from "lucide-react";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { FadeIn } from "@/components/motion";
import { getAttendanceReport } from "@/lib/reports/attendance-data";
import { parsePeriod, presets } from "@/lib/reports/period";
import { requireAdmin } from "@/lib/session";
import { hoursMinutes } from "@/lib/work-day";
import { PeriodForm } from "./period-form";

export default async function ReportsPage({
  params,
  searchParams,
}: PageProps<"/[locale]/reports">) {
  const { locale } = await params;
  setRequestLocale(locale);
  await requireAdmin(locale);
  const t = await getTranslations("reports");

  const quick = presets();
  const sp = await searchParams;
  const asked = parsePeriod(
    typeof sp.from === "string" ? sp.from : quick.month.from,
    typeof sp.to === "string" ? sp.to : quick.month.to,
  );
  const period = asked.ok ? asked : { ok: true as const, ...quick.month };
  const report = await getAttendanceReport(period.from, period.to);
  const dur = (min: number) => t("duration", hoursMinutes(min));

  return (
    <div className="space-y-6">
      <FadeIn>
        <h1 className="flex items-center gap-3 text-3xl font-bold tracking-tight">
          <FileSpreadsheet className="size-8 text-emerald-600" />
          {t("title")}
        </h1>
        <p className="mt-1 text-muted">{t("subtitle")}</p>
      </FadeIn>

      <FadeIn delay={0.05}>
        <PeriodForm
          from={period.from}
          to={period.to}
          presets={Object.entries(quick).map(([key, p]) => ({ key, ...p }))}
        />
      </FadeIn>

      <FadeIn delay={0.1} as="section" className="glass rounded-3xl p-5 sm:p-6">
        <h2 className="mb-1 text-lg font-bold">{t("previewTitle")}</h2>
        <p className="mb-4 text-sm text-muted">
          {t("previewText", { days: report.days.length })}
        </p>
        <div className="overflow-x-auto">
          <table
            className="w-full min-w-[36rem] text-sm"
            data-testid="report-preview"
          >
            <thead>
              <tr className="border-b border-soft text-left text-xs uppercase tracking-wider text-muted">
                <th className="py-2 pr-4 font-semibold">
                  {t("excel.employee")}
                </th>
                <th className="py-2 pr-4 text-right font-semibold">
                  {t("excel.daysWorked")}
                </th>
                <th className="py-2 pr-4 text-right font-semibold">
                  {t("excel.lateCount")}
                </th>
                <th className="py-2 pr-4 text-right font-semibold">
                  {t("excel.hoursInOffice")}
                </th>
                <th className="py-2 text-right font-semibold">
                  {t("excel.hoursOutOfOffice")}
                </th>
              </tr>
            </thead>
            <tbody>
              {report.summary.map((r) => (
                <tr
                  key={r.employeeId}
                  className="border-b border-soft/60 last:border-0"
                >
                  <td className="py-2.5 pr-4">
                    <p className="font-semibold">{r.fullName}</p>
                    <p className="text-xs text-muted">{r.position}</p>
                  </td>
                  <td className="py-2.5 pr-4 text-right tabular-nums">
                    {r.daysWorked}
                  </td>
                  <td className="py-2.5 pr-4 text-right tabular-nums">
                    {r.lateCount > 0 ? (
                      <span className="rounded-full bg-rose-500/15 px-2 py-0.5 font-semibold text-rose-600 dark:text-rose-400">
                        {r.lateCount}
                      </span>
                    ) : (
                      0
                    )}
                  </td>
                  <td className="py-2.5 pr-4 text-right tabular-nums">
                    {dur(r.minutesInOffice)}
                  </td>
                  <td className="py-2.5 text-right tabular-nums">
                    {dur(r.minutesOutOfOffice)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </FadeIn>
    </div>
  );
}
