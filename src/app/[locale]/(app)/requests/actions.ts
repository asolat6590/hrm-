"use server";

import { eq, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { getLocale } from "next-intl/server";
import { z } from "zod";
import { db, schema } from "@/db";
import { REQUEST_STATUSES } from "@/db/schema";
import { redirect } from "@/i18n/navigation";
import { isValidISODate } from "@/lib/dates";
import { canSetStatus, statusAfterAssign } from "@/lib/request-rules";
import { getCurrent } from "@/lib/session";

export type RequestError =
  | "required"
  | "not_found"
  | "forbidden"
  | "needs_assignee"
  | "bad_date"
  | "unknown";
export type RequestField =
  "clientId" | "description" | "assigneeId" | "dueDate";
export type RequestFormState = {
  errors?: Partial<Record<RequestField, RequestError>>;
  formError?: RequestError;
  values?: Record<string, string>;
};
export type ActionResult = { ok: true } | { ok: false; error: RequestError };

const NewRequest = z.object({
  clientId: z.string({ error: "required" }).min(1, "required"),
  description: z.string().trim().min(1, "required").max(2000),
  assigneeId: z
    .string()
    .optional()
    .transform((v) => v || null),
  dueDate: z
    .string()
    .optional()
    .transform((v) => v || null)
    .refine((v) => v === null || isValidISODate(v), "bad_date"),
});

async function employeeExists(id: string) {
  return !!(await db.query.employees.findFirst({
    where: eq(schema.employees.id, id),
  }));
}

export async function createRequest(
  _prev: RequestFormState,
  formData: FormData,
): Promise<RequestFormState> {
  const raw = Object.fromEntries(formData) as Record<string, string>;
  const values = Object.fromEntries(
    Object.entries(raw).filter(([k]) => !k.startsWith("$")),
  );

  const current = await getCurrent();
  if (current?.employee.role !== "admin")
    return { formError: "forbidden", values };

  const parsed = NewRequest.safeParse(raw);
  if (!parsed.success) {
    const errors: RequestFormState["errors"] = {};
    for (const i of parsed.error.issues) {
      // Only our own codes reach the UI; anything else (missing field, too long…) → "required".
      errors[i.path[0] as RequestField] =
        i.message === "bad_date" ? "bad_date" : "required";
    }
    return { errors, values };
  }
  const data = parsed.data;

  try {
    if (
      !(await db.query.clients.findFirst({
        where: eq(schema.clients.id, data.clientId),
      }))
    ) {
      return { errors: { clientId: "not_found" }, values };
    }
    if (data.assigneeId && !(await employeeExists(data.assigneeId))) {
      return { errors: { assigneeId: "not_found" }, values };
    }
    const [{ next }] = await db
      .select({
        next: sql<number>`coalesce(max(${schema.requests.number}), 1000) + 1`,
      })
      .from(schema.requests);
    await db.insert(schema.requests).values({
      number: Number(next),
      clientId: data.clientId,
      description: data.description,
      assigneeId: data.assigneeId,
      dueDate: data.dueDate,
      status: statusAfterAssign("new", data.assigneeId),
      createdBy: current.employee.id,
    });
  } catch (err) {
    console.error("createRequest failed", err);
    return { formError: "unknown", values };
  }

  revalidatePath("/[locale]", "layout");
  redirect({ href: "/requests", locale: await getLocale() });
  return {};
}

/** Admin assigns (or removes, with "") the responsible employee. */
export async function assignRequest(
  requestId: string,
  assigneeId: string,
): Promise<ActionResult> {
  const current = await getCurrent();
  if (current?.employee.role !== "admin")
    return { ok: false, error: "forbidden" };

  const req = await db.query.requests.findFirst({
    where: eq(schema.requests.id, requestId),
  });
  if (!req) return { ok: false, error: "not_found" };
  const nextAssignee = assigneeId || null;
  if (nextAssignee && !(await employeeExists(nextAssignee)))
    return { ok: false, error: "not_found" };

  const status = statusAfterAssign(req.status, nextAssignee);
  await db
    .update(schema.requests)
    .set({
      assigneeId: nextAssignee,
      status,
      closedAt: status === "done" ? req.closedAt : null,
    })
    .where(eq(schema.requests.id, requestId));
  revalidatePath("/[locale]", "layout");
  return { ok: true };
}

/** Admin or the assignee changes the status. */
export async function setRequestStatus(
  requestId: string,
  next: string,
): Promise<ActionResult> {
  const current = await getCurrent();
  if (!current) return { ok: false, error: "forbidden" };
  const status = z.enum(REQUEST_STATUSES).safeParse(next);
  if (!status.success) return { ok: false, error: "required" };

  const req = await db.query.requests.findFirst({
    where: eq(schema.requests.id, requestId),
  });
  if (!req) return { ok: false, error: "not_found" };

  const check = canSetStatus({
    role: current.employee.role,
    isAssignee: req.assigneeId === current.employee.id,
    hasAssignee: !!req.assigneeId,
    next: status.data,
  });
  if (!check.ok) return { ok: false, error: check.error };

  await db
    .update(schema.requests)
    .set({
      status: status.data,
      closedAt: status.data === "done" ? new Date() : null,
    })
    .where(eq(schema.requests.id, requestId));
  revalidatePath("/[locale]", "layout");
  return { ok: true };
}
