import "server-only";
import { asc, eq } from "drizzle-orm";
import { db, schema } from "@/db";

export async function listEmployees() {
  return db
    .select({
      id: schema.employees.id,
      fullName: schema.employees.fullName,
      position: schema.employees.position,
      role: schema.employees.role,
      status: schema.employees.status,
      username: schema.user.username,
      workplaceCode: schema.workplaces.code,
      workplacePc: schema.workplaces.pcCode,
    })
    .from(schema.employees)
    .innerJoin(schema.user, eq(schema.user.id, schema.employees.userId))
    .leftJoin(
      schema.workplaces,
      eq(schema.workplaces.employeeId, schema.employees.id),
    )
    .where(eq(schema.employees.isActive, true))
    .orderBy(asc(schema.employees.fullName));
}

export type EmployeeRow = Awaited<ReturnType<typeof listEmployees>>[number];

/** All desks with who sits there — for the workplace dropdown. */
export async function listWorkplaces() {
  return db
    .select({
      id: schema.workplaces.id,
      code: schema.workplaces.code,
      pcCode: schema.workplaces.pcCode,
      employeeId: schema.workplaces.employeeId,
      occupant: schema.employees.fullName,
    })
    .from(schema.workplaces)
    .leftJoin(
      schema.employees,
      eq(schema.employees.id, schema.workplaces.employeeId),
    )
    .orderBy(asc(schema.workplaces.code));
}

export type WorkplaceOption = Awaited<
  ReturnType<typeof listWorkplaces>
>[number];
