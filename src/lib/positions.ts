import "server-only";
import { and, desc, eq, inArray, isNull, ne } from "drizzle-orm";
import { db, schema } from "@/db";
import type { PositionSource } from "@/db/schema";
import { todayISO } from "@/lib/dates";
import { checkReport, thinTrack } from "@/lib/position-rules";
import type {
  LivePosition,
  PositionReport,
  RejectReason,
  TrackedPerson,
} from "@/lib/positions-schema";

/**
 * The one place where positions enter the system.
 * Rules (CLAUDE.md §6): only between "Я пришёл" and "Закончить работу";
 * indoor points only for people in the office, outdoor — only for people out
 * of the office or followed by phone (src/lib/position-rules.ts).
 */
export async function ingestPositions(
  reports: PositionReport[],
  opts: { source: PositionSource; onlyEmployeeId?: string },
): Promise<{
  accepted: number;
  rejected: { index: number; employeeId: string; reason: RejectReason }[];
}> {
  const ids = [...new Set(reports.map((r) => r.employeeId))];
  const [people, days] = await Promise.all([
    db
      .select({
        id: schema.employees.id,
        status: schema.employees.status,
        isActive: schema.employees.isActive,
        phoneTracking: schema.employees.phoneTracking,
      })
      .from(schema.employees)
      .where(inArray(schema.employees.id, ids)),
    db
      .select({
        id: schema.workDays.id,
        employeeId: schema.workDays.employeeId,
        firstCheckIn: schema.workDays.firstCheckIn,
      })
      .from(schema.workDays)
      .where(
        and(
          inArray(schema.workDays.employeeId, ids),
          eq(schema.workDays.date, todayISO()),
          isNull(schema.workDays.lastCheckOut),
        ),
      ),
  ]);
  const person = new Map(people.map((p) => [p.id, p]));
  const openDay = new Map(days.map((d) => [d.employeeId, d]));

  const rejected: {
    index: number;
    employeeId: string;
    reason: RejectReason;
  }[] = [];
  const points: (typeof schema.locationPoints.$inferInsert)[] = [];
  const latest = new Map<
    string,
    typeof schema.employeePositions.$inferInsert
  >();
  const now = Date.now();

  for (const [index, r] of reports.entries()) {
    const reject = (reason: RejectReason) =>
      rejected.push({ index, employeeId: r.employeeId, reason });
    const p = person.get(r.employeeId);
    if (!p?.isActive) {
      reject("unknown_employee");
      continue;
    }
    if (opts.onlyEmployeeId && opts.onlyEmployeeId !== r.employeeId) {
      reject("not_allowed");
      continue;
    }
    const day = openDay.get(r.employeeId);
    const at = r.recordedAt ? new Date(r.recordedAt) : new Date(now);
    const problem = checkReport({
      status: p.status,
      phoneTracking: p.phoneTracking,
      kind: r.kind,
      source: opts.source,
      checkedInAt: day?.firstCheckIn ?? null,
      at,
      now,
    });
    if (problem || !day) {
      reject(problem ?? "no_open_day");
      continue;
    }

    const values = {
      kind: r.kind,
      x: r.kind === "indoor" ? r.x : null,
      y: r.kind === "indoor" ? r.y : null,
      lat: r.kind === "outdoor" ? r.lat : null,
      lng: r.kind === "outdoor" ? r.lng : null,
      accuracyM: r.kind === "outdoor" ? (r.accuracy ?? null) : null,
      source: opts.source,
      recordedAt: at,
    };
    points.push({ employeeId: r.employeeId, workDayId: day.id, ...values });
    const prev = latest.get(r.employeeId);
    if (!prev || (prev.recordedAt as Date) <= at) {
      latest.set(r.employeeId, { employeeId: r.employeeId, ...values });
    }
  }

  if (points.length > 0) {
    await db.transaction(async (tx) => {
      await tx.insert(schema.locationPoints).values(points);
      for (const row of latest.values()) {
        const { employeeId, ...rest } = row;
        await tx
          .insert(schema.employeePositions)
          .values(row)
          .onConflictDoUpdate({
            target: schema.employeePositions.employeeId,
            set: rest,
          });
      }
    });
  }
  return { accepted: points.length, rejected };
}

/** Forget the current position (status changed — the old point is wrong now). */
export async function clearPosition(employeeId: string) {
  await db
    .delete(schema.employeePositions)
    .where(eq(schema.employeePositions.employeeId, employeeId));
}

/**
 * Current positions of people at work. Employees see only who is where in
 * the office (and themselves); the city map is for admins.
 */
export async function listLivePositions(viewer: {
  id: string;
  role: "admin" | "employee";
}): Promise<LivePosition[]> {
  const rows = await db
    .select({
      employeeId: schema.employees.id,
      fullName: schema.employees.fullName,
      status: schema.employees.status,
      reason: schema.employees.statusReason,
      phoneTracking: schema.employees.phoneTracking,
      kind: schema.employeePositions.kind,
      x: schema.employeePositions.x,
      y: schema.employeePositions.y,
      lat: schema.employeePositions.lat,
      lng: schema.employeePositions.lng,
      accuracy: schema.employeePositions.accuracyM,
      source: schema.employeePositions.source,
      recordedAt: schema.employeePositions.recordedAt,
    })
    .from(schema.employeePositions)
    .innerJoin(
      schema.employees,
      eq(schema.employees.id, schema.employeePositions.employeeId),
    )
    .where(
      and(
        eq(schema.employees.isActive, true),
        ne(schema.employees.status, "off_work"),
      ),
    );

  const visible = rows.filter((r) => {
    // A point of the wrong kind is left over from before a status change.
    if (r.kind === "indoor" && r.status !== "in_office") return false;
    if (
      r.kind === "outdoor" &&
      r.status !== "out_of_office" &&
      !r.phoneTracking
    )
      return false;
    return (
      r.kind === "indoor" ||
      viewer.role === "admin" ||
      r.employeeId === viewer.id
    );
  });

  const visiting = visible
    .filter((r) => r.kind === "outdoor" && r.reason === "client_visit")
    .map((r) => r.employeeId);
  const targets = await visitTargets(visiting);

  return visible.map((r) => ({
    ...r,
    status: r.status as LivePosition["status"],
    recordedAt: r.recordedAt.toISOString(),
    target: targets.get(r.employeeId) ?? null,
  }));
}

/** For people on a client visit: the client of the request they left for. */
export async function visitTargets(employeeIds: string[]) {
  const result = new Map<
    string,
    { requestNumber: number; clientName: string; lat: number; lng: number }
  >();
  if (employeeIds.length === 0) return result;
  const rows = await db
    .select({
      employeeId: schema.attendanceEvents.employeeId,
      requestNumber: schema.requests.number,
      clientName: schema.clients.name,
      lat: schema.clients.lat,
      lng: schema.clients.lng,
    })
    .from(schema.attendanceEvents)
    .innerJoin(
      schema.requests,
      eq(schema.requests.id, schema.attendanceEvents.requestId),
    )
    .innerJoin(schema.clients, eq(schema.clients.id, schema.requests.clientId))
    .where(
      and(
        inArray(schema.attendanceEvents.employeeId, employeeIds),
        eq(schema.attendanceEvents.reason, "client_visit"),
      ),
    )
    .orderBy(desc(schema.attendanceEvents.occurredAt));
  for (const r of rows) {
    if (result.has(r.employeeId) || r.lat == null || r.lng == null) continue;
    result.set(r.employeeId, {
      requestNumber: r.requestNumber,
      clientName: r.clientName,
      lat: r.lat,
      lng: r.lng,
    });
  }
  return result;
}

/** People followed by phone + today's path since check-in (admin only). */
export async function listTracked(): Promise<TrackedPerson[]> {
  const people = await db
    .select({
      employeeId: schema.employees.id,
      fullName: schema.employees.fullName,
      status: schema.employees.status,
      workDayId: schema.workDays.id,
      checkIn: schema.workDays.firstCheckIn,
      checkOut: schema.workDays.lastCheckOut,
    })
    .from(schema.employees)
    .leftJoin(
      schema.workDays,
      and(
        eq(schema.workDays.employeeId, schema.employees.id),
        eq(schema.workDays.date, todayISO()),
      ),
    )
    .where(
      and(
        eq(schema.employees.isActive, true),
        eq(schema.employees.phoneTracking, true),
      ),
    )
    .orderBy(schema.employees.fullName);

  return Promise.all(
    people.map(async ({ workDayId, checkIn, checkOut, ...p }) => {
      const points = workDayId
        ? await db
            .select({
              lat: schema.locationPoints.lat,
              lng: schema.locationPoints.lng,
              accuracy: schema.locationPoints.accuracyM,
              recordedAt: schema.locationPoints.recordedAt,
            })
            .from(schema.locationPoints)
            .where(
              and(
                eq(schema.locationPoints.workDayId, workDayId),
                eq(schema.locationPoints.kind, "outdoor"),
                eq(schema.locationPoints.source, "phone"),
              ),
            )
            .orderBy(schema.locationPoints.recordedAt)
        : [];
      return {
        ...p,
        checkInAt: checkIn?.toISOString() ?? null,
        checkOutAt: checkOut?.toISOString() ?? null,
        lastPointAt: points.at(-1)?.recordedAt.toISOString() ?? null,
        accuracy: points.at(-1)?.accuracy ?? null,
        track: thinTrack(points),
      };
    }),
  );
}
