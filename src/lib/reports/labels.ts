import "server-only";
import { getTranslations } from "next-intl/server";
import type { ReportLabels } from "./types";

/** Column headers in the user's language (ru / uz). */
export async function reportLabels(locale: string): Promise<ReportLabels> {
  const t = await getTranslations({ locale, namespace: "reports.excel" });
  const keys: (keyof ReportLabels)[] = [
    "sheetSummary",
    "sheetDays",
    "period",
    "generated",
    "total",
    "employee",
    "daysWorked",
    "lateCount",
    "hoursInOffice",
    "hoursOutOfOffice",
    "date",
    "checkIn",
    "checkOut",
    "lateMinutes",
  ];
  return Object.fromEntries(keys.map((k) => [k, t(k)])) as ReportLabels;
}
