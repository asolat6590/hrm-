import "server-only";
import { and, eq, inArray, max } from "drizzle-orm";
import { db, schema } from "@/db";
import { closeStaleDays } from "@/lib/attendance-server";
import { listActiveEmployees, listSeats, listZones } from "@/lib/office-data";
import { type OfficePerson, officeSpot } from "@/lib/office-place";

/** Everyone whose status is "in office" right now, and nobody else. */
export async function listPeopleInOffice(): Promise<OfficePerson[]> {
  await closeStaleDays();
  const rows = await db
    .select({
      id: schema.employees.id,
      fullName: schema.employees.fullName,
      statusChangedAt: schema.employees.statusChangedAt,
      kind: schema.employeePositions.kind,
      x: schema.employeePositions.x,
      y: schema.employeePositions.y,
    })
    .from(schema.employees)
    .leftJoin(
      schema.employeePositions,
      eq(schema.employeePositions.employeeId, schema.employees.id),
    )
    .where(
      and(
        eq(schema.employees.isActive, true),
        eq(schema.employees.status, "in_office"),
      ),
    )
    .orderBy(schema.employees.fullName);
  if (rows.length === 0) return [];

  const [seats, zones, everyone, marks] = await Promise.all([
    listSeats(),
    listZones(),
    listActiveEmployees(),
    db
      .select({
        employeeId: schema.attendanceEvents.employeeId,
        at: max(schema.attendanceEvents.occurredAt),
      })
      .from(schema.attendanceEvents)
      .where(
        inArray(
          schema.attendanceEvents.employeeId,
          rows.map((r) => r.id),
        ),
      )
      .groupBy(schema.attendanceEvents.employeeId),
  ]);
  const markBy = new Map(marks.map((m) => [m.employeeId, m.at]));

  return rows.map((r) => {
    const position =
      r.kind === "indoor" && r.x != null && r.y != null
        ? { x: r.x, y: r.y }
        : null;
    const seat = seats.find((s) => s.employeeId === r.id) ?? null;
    return {
      employeeId: r.id,
      fullName: r.fullName,
      colorIndex: everyone.findIndex((e) => e.id === r.id),
      ...officeSpot(position, seat, zones),
      lastMarkAt: (markBy.get(r.id) ?? r.statusChangedAt).toISOString(),
    };
  });
}
