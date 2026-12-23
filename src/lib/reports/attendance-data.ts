import "server-only";
import { and, eq, gte, inArray, lt, or } from "drizzle-orm";
import { db, schema } from "@/db";
import { tashkentTime } from "@/lib/attendance";
import { closeStaleDays, getSettings } from "@/lib/attendance-server";
import { addDaysISO, todayISO } from "@/lib/dates";
import { type DayEvent, summarizeDay } from "@/lib/work-day";
import type { AttendanceReport, DayRow, SummaryRow } from "./types";

/**
 * Attendance for a period (dates in Asia/Tashkent, both inclusive), computed
 * from the event log: one row per employee per day + totals per employee.
 */
export async function getAttendanceReport(
  from: string,
  to: string,
): Promise<AttendanceReport> {
  await closeStaleDays();
  const rules = await getSettings();
  const start = tashkentTime(from, "00:00");
  const end = tashkentTime(addDaysISO(to, 1), "00:00");

  const events = await db
    .select({
      employeeId: schema.attendanceEvents.employeeId,
      type: schema.attendanceEvents.type,
      reason: schema.attendanceEvents.reason,
      occurredAt: schema.attendanceEvents.occurredAt,
    })
    .from(schema.attendanceEvents)
    .where(
      and(
        gte(schema.attendanceEvents.occurredAt, start),
        lt(schema.attendanceEvents.occurredAt, end),
      ),
    );

  const withEvents = [...new Set(events.map((e) => e.employeeId))];
  const people = await db
    .select({
      id: schema.employees.id,
      fullName: schema.employees.fullName,
      position: schema.employees.position,
    })
    .from(schema.employees)
    .where(
      or(
        and(
          eq(schema.employees.isActive, true),
          eq(schema.employees.role, "employee"),
        ),
        withEvents.length
          ? inArray(schema.employees.id, withEvents)
          : undefined,
      ),
    )
    .orderBy(schema.employees.fullName);

  // employee → date → events
  const byDay = new Map<string, Map<string, DayEvent[]>>();
  for (const e of events) {
    const date = todayISO(e.occurredAt);
    const days = byDay.get(e.employeeId) ?? new Map<string, DayEvent[]>();
    const list = days.get(date) ?? [];
    list.push(e);
    days.set(date, list);
    byDay.set(e.employeeId, days);
  }

  const today = todayISO();
  const now = new Date();
  const days: DayRow[] = [];
  const summary: SummaryRow[] = [];

  for (const p of people) {
    const total: SummaryRow = {
      employeeId: p.id,
      fullName: p.fullName,
      position: p.position,
      daysWorked: 0,
      lateCount: 0,
      lateMinutes: 0,
      minutesInOffice: 0,
      minutesOutOfOffice: 0,
    };
    const personDays = byDay.get(p.id) ?? new Map();
    for (const [date, list] of [...personDays.entries()].sort()) {
      const s = summarizeDay(list, rules, date === today ? now : undefined);
      if (!s.firstCheckIn) continue; // only an auto check-out — not a work day
      days.push({ date, fullName: p.fullName, ...s });
      total.daysWorked++;
      if (s.isLate) total.lateCount++;
      total.lateMinutes += s.lateMinutes;
      total.minutesInOffice += s.minutesInOffice;
      total.minutesOutOfOffice += s.minutesOutOfOffice;
    }
    summary.push(total);
  }
  days.sort(
    (a, b) =>
      a.date.localeCompare(b.date) ||
      a.fullName.localeCompare(b.fullName, "ru"),
  );
  return { from, to, generatedAt: now, summary, days };
}
