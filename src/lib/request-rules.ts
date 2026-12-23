/**
 * Request status rules (SPEC.md §3a). Pure functions — covered by unit tests.
 *
 *   new ──assign──▶ assigned ──▶ in_progress ──▶ done
 *    ▲                 │
 *    └────unassign─────┘
 */
import type { RequestStatus, Role } from "@/db/schema";

/** Status after the assignee changes. */
export function statusAfterAssign(
  current: RequestStatus,
  assigneeId: string | null,
): RequestStatus {
  if (!assigneeId) return "new";
  return current === "new" ? "assigned" : current;
}

export type StatusCheck =
  { ok: true } | { ok: false; error: "forbidden" | "needs_assignee" };

/** Can this user move the request to `next`? */
export function canSetStatus(input: {
  role: Role;
  isAssignee: boolean;
  hasAssignee: boolean;
  next: RequestStatus;
}): StatusCheck {
  const { role, isAssignee, hasAssignee, next } = input;
  if (role !== "admin" && !isAssignee) return { ok: false, error: "forbidden" };
  // "new" means "nobody is responsible": it is set only by removing the assignee.
  if (next === "new") return { ok: false, error: "forbidden" };
  if (!hasAssignee) return { ok: false, error: "needs_assignee" };
  // The assignee moves the work forward; only the admin may set "assigned" back.
  if (role !== "admin" && next === "assigned")
    return { ok: false, error: "forbidden" };
  return { ok: true };
}

/** Which statuses to offer in the UI. */
export function statusOptions(
  role: Role,
  hasAssignee: boolean,
): RequestStatus[] {
  if (!hasAssignee) return [];
  return role === "admin"
    ? ["assigned", "in_progress", "done"]
    : ["in_progress", "done"];
}

export function isOverdue(
  dueDate: string | null,
  status: RequestStatus,
  today: string,
): boolean {
  return !!dueDate && status !== "done" && dueDate < today;
}
