/**
 * Pure attendance rules (no database): lateness, deadlines, Tashkent time.
 * Safe to import on the client and in tests.
 */
import type { Status } from "@/db/schema";
import { TIME_ZONE, todayISO } from "@/lib/dates";

export type WorkRules = {
  /** "HH:MM" */
  workdayStart: string;
  lateGraceMinutes: number;
  /** ISO weekdays, "1,2,3,4,5" (1 = Monday). */
  workingDays: string;
};

export const DEFAULT_RULES: WorkRules = {
  workdayStart: "09:00",
  lateGraceMinutes: 5,
  workingDays: "1,2,3,4,5",
};

/** "09:00" + 5 → "09:05" (wraps past midnight). */
export function addMinutesHHMM(hhmm: string, minutes: number): string {
  const [h, m] = hhmm.split(":").map(Number);
  const total = (((h * 60 + m + minutes) % 1440) + 1440) % 1440;
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}

/** Asia/Tashkent is UTC+5 all year (no daylight saving since 1992). */
const TASHKENT_OFFSET = "+05:00";

/** The moment "HH:MM" happens on a Tashkent date (YYYY-MM-DD). */
export function tashkentTime(dateISO: string, hhmm: string): Date {
  return new Date(`${dateISO}T${hhmm}:00${TASHKENT_OFFSET}`);
}

/** ISO weekday (1 = Monday … 7 = Sunday) of a YYYY-MM-DD date. */
export function isoWeekday(dateISO: string): number {
  const d = new Date(`${dateISO}T00:00:00Z`).getUTCDay();
  return d === 0 ? 7 : d;
}

export function isWorkingDay(dateISO: string, rules: WorkRules): boolean {
  const days = rules.workingDays
    .split(",")
    .map((d) => Number(d.trim()))
    .filter(Boolean);
  return days.includes(isoWeekday(dateISO));
}

/** Last on-time moment of the day: start + grace (09:05:00). */
export function lateDeadline(dateISO: string, rules: WorkRules): Date {
  const start = tashkentTime(dateISO, rules.workdayStart);
  return new Date(start.getTime() + rules.lateGraceMinutes * 60_000);
}

export type Lateness = { isLate: boolean; lateMinutes: number };

/**
 * First check-in of the day → lateness.
 * Up to 09:05:00 inclusive is on time; from 09:05:01 it is late and minutes are
 * counted from 09:00, rounded up (09:05:01 → 6 min). Non-working days: never late.
 */
export function calcLateness(checkIn: Date, rules: WorkRules): Lateness {
  const date = todayISO(checkIn);
  if (!isWorkingDay(date, rules)) return { isLate: false, lateMinutes: 0 };
  if (checkIn.getTime() <= lateDeadline(date, rules).getTime()) {
    return { isLate: false, lateMinutes: 0 };
  }
  const start = tashkentTime(date, rules.workdayStart).getTime();
  return {
    isLate: true,
    lateMinutes: Math.ceil((checkIn.getTime() - start) / 60_000),
  };
}

/** True once the grace period of a working day is over (used for "not checked in"). */
export function isPastDeadline(now: Date, rules: WorkRules): boolean {
  const date = todayISO(now);
  return (
    isWorkingDay(date, rules) &&
    now.getTime() > lateDeadline(date, rules).getTime()
  );
}

/** Allowed status changes (SPEC §3). */
export function canCheckIn(status: Status) {
  return status === "off_work" || status === "out_of_office";
}
export function canFinishWork(status: Status) {
  return status === "in_office" || status === "out_of_office";
}

export { TIME_ZONE };
