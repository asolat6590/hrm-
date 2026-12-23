/**
 * Day totals from attendance events (pure — tested in tests/work-day.test.ts).
 *
 *   check_in                      → in the office
 *   check_out lunch/visit/personal → out of the office (until the next check_in)
 *   check_out end_of_day          → day over
 *
 * Example: in 09:12, lunch 13:00–14:00, leave 18:00 →
 *   late 12 min, in office 7 h 48 min, out of office 1 h.
 */
import type { ExitReason } from "@/db/schema";
import { calcLateness, type WorkRules } from "@/lib/attendance";

export type DayEvent = {
  type: "check_in" | "check_out";
  reason: ExitReason | null;
  occurredAt: Date;
};

export type DaySummary = {
  firstCheckIn: Date | null;
  /** "Конец дня"; null while the day is still open. */
  lastCheckOut: Date | null;
  isLate: boolean;
  lateMinutes: number;
  minutesInOffice: number;
  minutesOutOfOffice: number;
  /** Times the employee left the office during the day (not "end of day"). */
  exits: number;
};

/**
 * @param until  for a day that is still open (today): count up to this moment.
 */
export function summarizeDay(
  events: DayEvent[],
  rules: WorkRules,
  until?: Date,
): DaySummary {
  const sorted = [...events].sort(
    (a, b) => a.occurredAt.getTime() - b.occurredAt.getTime(),
  );
  let state: "off" | "in" | "out" = "off";
  let since = 0;
  let inMs = 0;
  let outMs = 0;
  let exits = 0;
  let first: Date | null = null;
  let last: Date | null = null;

  for (const e of sorted) {
    const t = e.occurredAt.getTime();
    if (state === "in") inMs += t - since;
    if (state === "out") outMs += t - since;

    if (e.type === "check_in") {
      first ??= e.occurredAt;
      state = "in";
      last = null; // came back after "end of day" → the day is open again
    } else if (e.reason === "end_of_day" || e.reason === null) {
      state = "off";
      last = e.occurredAt;
    } else {
      if (state === "in") exits++;
      state = "out";
    }
    since = t;
  }
  if (state !== "off" && until && until.getTime() > since) {
    if (state === "in") inMs += until.getTime() - since;
    else outMs += until.getTime() - since;
  }

  const late = first
    ? calcLateness(first, rules)
    : { isLate: false, lateMinutes: 0 };
  return {
    firstCheckIn: first,
    lastCheckOut: last,
    ...late,
    minutesInOffice: Math.round(inMs / 60_000),
    minutesOutOfOffice: Math.round(outMs / 60_000),
    exits,
  };
}

/** 468 → "7 ч 48 мин" style parts. */
export function hoursMinutes(minutes: number) {
  return { h: Math.floor(minutes / 60), m: minutes % 60 };
}
