import { addDaysISO, isValidISODate, todayISO } from "@/lib/dates";

export const MAX_PERIOD_DAYS = 366;

export type PeriodError = "bad_date" | "from_after_to" | "too_long";

/** Checks ?from=&to= (YYYY-MM-DD, inclusive). */
export function parsePeriod(
  from: string | null | undefined,
  to: string | null | undefined,
): { ok: true; from: string; to: string } | { ok: false; error: PeriodError } {
  if (!from || !to || !isValidISODate(from) || !isValidISODate(to)) {
    return { ok: false, error: "bad_date" };
  }
  if (from > to) return { ok: false, error: "from_after_to" };
  if (addDaysISO(from, MAX_PERIOD_DAYS) <= to) {
    return { ok: false, error: "too_long" };
  }
  return { ok: true, from, to };
}

/** Quick choices on the page; "this month" is the default. */
export function presets(today = todayISO()) {
  const monthStart = `${today.slice(0, 8)}01`;
  const prevMonthEnd = addDaysISO(monthStart, -1);
  const prevMonthStart = `${prevMonthEnd.slice(0, 8)}01`;
  const weekday = new Date(`${today}T00:00:00Z`).getUTCDay() || 7;
  const weekStart = addDaysISO(today, 1 - weekday);
  return {
    today: { from: today, to: today },
    week: { from: weekStart, to: today },
    month: { from: monthStart, to: today },
    lastMonth: { from: prevMonthStart, to: prevMonthEnd },
  };
}
