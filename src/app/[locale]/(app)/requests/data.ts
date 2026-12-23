import "server-only";
import { and, asc, desc, eq, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/sqlite-core";
import { db, schema } from "@/db";
import type { RequestStatus } from "@/db/schema";

const assignee = alias(schema.employees, "assignee");

const requestFields = {
  id: schema.requests.id,
  number: schema.requests.number,
  description: schema.requests.description,
  status: schema.requests.status,
  dueDate: schema.requests.dueDate,
  createdAt: schema.requests.createdAt,
  assigneeId: schema.requests.assigneeId,
  assigneeName: assignee.fullName,
  clientId: schema.clients.id,
  clientName: schema.clients.name,
  clientPhone: schema.clients.phone,
  clientAddress: schema.clients.address,
  clientLat: schema.clients.lat,
  clientLng: schema.clients.lng,
};

function baseQuery() {
  return db
    .select(requestFields)
    .from(schema.requests)
    .innerJoin(schema.clients, eq(schema.clients.id, schema.requests.clientId))
    .leftJoin(assignee, eq(assignee.id, schema.requests.assigneeId));
}

/** `onlyAssigneeId` — employees see only their own requests. */
export async function listRequests(opts: {
  status?: RequestStatus;
  onlyAssigneeId?: string;
}) {
  const where = and(
    opts.status ? eq(schema.requests.status, opts.status) : undefined,
    opts.onlyAssigneeId
      ? eq(schema.requests.assigneeId, opts.onlyAssigneeId)
      : undefined,
  );
  return baseQuery().where(where).orderBy(
    // open first, then by due date (no date — last), newest first
    sql`case when ${schema.requests.status} = 'done' then 1 else 0 end`,
    sql`${schema.requests.dueDate} is null`,
    asc(schema.requests.dueDate),
    desc(schema.requests.number),
  );
}

export type RequestRow = Awaited<ReturnType<typeof listRequests>>[number];

export async function countByStatus(onlyAssigneeId?: string) {
  const rows = await db
    .select({ status: schema.requests.status, n: sql<number>`count(*)` })
    .from(schema.requests)
    .where(
      onlyAssigneeId
        ? eq(schema.requests.assigneeId, onlyAssigneeId)
        : undefined,
    )
    .groupBy(schema.requests.status);
  return Object.fromEntries(
    rows.map((r) => [r.status, Number(r.n)]),
  ) as Partial<Record<RequestStatus, number>>;
}

export async function getRequest(id: string) {
  const [row] = await baseQuery().where(eq(schema.requests.id, id));
  return row;
}

export function listAssignees() {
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

export type AssigneeOption = Awaited<ReturnType<typeof listAssignees>>[number];

export function listClientOptions() {
  return db
    .select({ id: schema.clients.id, name: schema.clients.name })
    .from(schema.clients)
    .orderBy(asc(schema.clients.name));
}
