import "server-only";
import { asc, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { GENERATED_PLAN } from "@/lib/office-layout";

export async function getPlan() {
  const plan = await db.query.officePlan.findFirst({
    where: eq(schema.officePlan.id, 1),
  });
  return {
    imageFile: plan?.imageFile ?? null,
    width: plan?.imageFile ? plan.width : GENERATED_PLAN.width,
    height: plan?.imageFile ? plan.height : GENERATED_PLAN.height,
    version: plan?.updatedAt?.getTime() ?? 0,
  };
}

export function listSeats() {
  return db
    .select({
      id: schema.workplaces.id,
      code: schema.workplaces.code,
      pcCode: schema.workplaces.pcCode,
      x: schema.workplaces.x,
      y: schema.workplaces.y,
      employeeId: schema.workplaces.employeeId,
      employeeName: schema.employees.fullName,
      employeePosition: schema.employees.position,
      employeeStatus: schema.employees.status,
      employeeReason: schema.employees.statusReason,
    })
    .from(schema.workplaces)
    .leftJoin(
      schema.employees,
      eq(schema.employees.id, schema.workplaces.employeeId),
    )
    .orderBy(asc(schema.workplaces.code));
}

export type SeatRow = Awaited<ReturnType<typeof listSeats>>[number];

export function listZones() {
  return db.select().from(schema.officeZones);
}

export function listActiveEmployees() {
  return db
    .select({
      id: schema.employees.id,
      fullName: schema.employees.fullName,
      position: schema.employees.position,
    })
    .from(schema.employees)
    .where(eq(schema.employees.isActive, true))
    .orderBy(asc(schema.employees.fullName));
}
