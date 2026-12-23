import "server-only";
import { and, eq, inArray, isNull, lt, ne } from "drizzle-orm";
import { db, schema } from "@/db";
import type { Employee, Settings, WorkDay } from "@/db/schema";
import {
  calcLateness,
  canCheckIn,
  canFinishWork,
  tashkentTime,
} from "@/lib/attendance";
import { todayISO } from "@/lib/dates";

export type AttendanceError = "already_in" | "not_in" | "unknown";

/** The settings row; created with defaults on first use. */
export async function getSettings(): Promise<Settings> {
  const row = await db.query.settings.findFirst();
  if (row) return row;
  await db.insert(schema.settings).values({ id: 1 }).onConflictDoNothing();
  return (await db.query.settings.findFirst()) as Settings;
}

/**
 * Employees who forgot "Закончить работу" on an earlier day: write an automatic
 * check-out at that day's auto-close time and set them to "off_work".
 * Called lazily on page loads, so no background job is needed.
 */
export async function closeStaleDays(employeeId?: string): Promise<number> {
  const today = todayISO();
  const open = await db
    .select()
    .from(schema.workDays)
    .where(
      and(
        isNull(schema.workDays.lastCheckOut),
        lt(schema.workDays.date, today),
        employeeId ? eq(schema.workDays.employeeId, employeeId) : undefined,
      ),
    );
  if (open.length === 0) return 0;
  const { autoCloseTime } = await getSettings();

  for (const day of open) {
    const at = tashkentTime(day.date, autoCloseTime);
    await db.transaction(async (tx) => {
      await tx.insert(schema.attendanceEvents).values({
        employeeId: day.employeeId,
        type: "check_out",
        reason: "end_of_day",
        occurredAt: at,
        source: "auto",
      });
      await tx
        .update(schema.workDays)
        .set({ lastCheckOut: at, autoClosed: true })
        .where(eq(schema.workDays.id, day.id));
      await tx
        .update(schema.employees)
        .set({
          status: "off_work",
          statusReason: "end_of_day",
          statusChangedAt: at,
        })
        .where(
          and(
            eq(schema.employees.id, day.employeeId),
            ne(schema.employees.status, "off_work"),
          ),
        );
      // The old point belongs to the previous status.
      await tx
        .delete(schema.employeePositions)
        .where(eq(schema.employeePositions.employeeId, day.employeeId));
    });
  }
  return open.length;
}

export async function getTodayWorkDay(
  employeeId: string,
): Promise<WorkDay | undefined> {
  return db.query.workDays.findFirst({
    where: and(
      eq(schema.workDays.employeeId, employeeId),
      eq(schema.workDays.date, todayISO()),
    ),
  });
}

/** "Я пришёл": first check-in of the day decides lateness; later ones don't. */
export async function recordCheckIn(
  employee: Employee,
  now = new Date(),
): Promise<{ ok: true; day: WorkDay } | { ok: false; error: AttendanceError }> {
  await closeStaleDays(employee.id);
  const fresh = await db.query.employees.findFirst({
    where: eq(schema.employees.id, employee.id),
  });
  if (!fresh || !canCheckIn(fresh.status))
    return { ok: false, error: "already_in" };

  const rules = await getSettings();
  const date = todayISO(now);
  const existing = await getTodayWorkDay(employee.id);

  await db.transaction(async (tx) => {
    await tx.insert(schema.attendanceEvents).values({
      employeeId: employee.id,
      type: "check_in",
      occurredAt: now,
    });
    if (existing) {
      // Came back after "end of day" — reopen the day, keep the first check-in.
      await tx
        .update(schema.workDays)
        .set({ lastCheckOut: null, autoClosed: false })
        .where(eq(schema.workDays.id, existing.id));
    } else {
      const late = calcLateness(now, rules);
      await tx.insert(schema.workDays).values({
        employeeId: employee.id,
        date,
        firstCheckIn: now,
        isLate: late.isLate,
        lateMinutes: late.lateMinutes,
      });
    }
    await tx
      .update(schema.employees)
      .set({ status: "in_office", statusReason: null, statusChangedAt: now })
      .where(eq(schema.employees.id, employee.id));
    // The old point belongs to the previous status.
    await tx
      .delete(schema.employeePositions)
      .where(eq(schema.employeePositions.employeeId, employee.id));
  });

  return { ok: true, day: (await getTodayWorkDay(employee.id)) as WorkDay };
}

/** "Закончить работу": check-out with reason end_of_day → off_work. */
export async function recordFinishWork(
  employee: Employee,
  now = new Date(),
): Promise<{ ok: true } | { ok: false; error: AttendanceError }> {
  const fresh = await db.query.employees.findFirst({
    where: eq(schema.employees.id, employee.id),
  });
  if (!fresh || !canFinishWork(fresh.status))
    return { ok: false, error: "not_in" };

  const day = await getTodayWorkDay(employee.id);
  await db.transaction(async (tx) => {
    await tx.insert(schema.attendanceEvents).values({
      employeeId: employee.id,
      type: "check_out",
      reason: "end_of_day",
      occurredAt: now,
    });
    if (day) {
      await tx
        .update(schema.workDays)
        .set({ lastCheckOut: now })
        .where(eq(schema.workDays.id, day.id));
    }
    await tx
      .update(schema.employees)
      .set({
        status: "off_work",
        statusReason: "end_of_day",
        statusChangedAt: now,
      })
      .where(eq(schema.employees.id, employee.id));
    // The old point belongs to the previous status.
    await tx
      .delete(schema.employeePositions)
      .where(eq(schema.employeePositions.employeeId, employee.id));
  });
  return { ok: true };
}

export type TodayRow = {
  id: string;
  fullName: string;
  position: string;
  firstCheckIn: Date | null;
  lastCheckOut: Date | null;
  isLate: boolean;
  lateMinutes: number;
};

/** Every active employee (not admins) with today's check-in, if any. */
export async function listTodayAttendance(): Promise<TodayRow[]> {
  await closeStaleDays();
  const people = await db
    .select({
      id: schema.employees.id,
      fullName: schema.employees.fullName,
      position: schema.employees.position,
    })
    .from(schema.employees)
    .where(
      and(
        eq(schema.employees.isActive, true),
        eq(schema.employees.role, "employee"),
      ),
    )
    .orderBy(schema.employees.fullName);
  if (people.length === 0) return [];

  const days = await db
    .select()
    .from(schema.workDays)
    .where(
      and(
        eq(schema.workDays.date, todayISO()),
        inArray(
          schema.workDays.employeeId,
          people.map((p) => p.id),
        ),
      ),
    );
  const byEmployee = new Map(days.map((d) => [d.employeeId, d]));

  return people.map((p) => {
    const d = byEmployee.get(p.id);
    return {
      ...p,
      firstCheckIn: d?.firstCheckIn ?? null,
      lastCheckOut: d?.lastCheckOut ?? null,
      isLate: d?.isLate ?? false,
      lateMinutes: d?.lateMinutes ?? 0,
    };
  });
}
