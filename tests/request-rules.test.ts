import { describe, expect, it } from "vitest";
import {
  canSetStatus,
  isOverdue,
  statusAfterAssign,
  statusOptions,
} from "@/lib/request-rules";

describe("statusAfterAssign", () => {
  it("new + assignee → assigned", () => {
    expect(statusAfterAssign("new", "e1")).toBe("assigned");
  });
  it("keeps in_progress / done when the assignee changes", () => {
    expect(statusAfterAssign("in_progress", "e2")).toBe("in_progress");
    expect(statusAfterAssign("done", "e2")).toBe("done");
  });
  it("removing the assignee returns the request to new", () => {
    expect(statusAfterAssign("in_progress", null)).toBe("new");
    expect(statusAfterAssign("assigned", null)).toBe("new");
  });
});

describe("canSetStatus", () => {
  const admin = {
    role: "admin" as const,
    isAssignee: false,
    hasAssignee: true,
  };
  const assignee = {
    role: "employee" as const,
    isAssignee: true,
    hasAssignee: true,
  };
  const stranger = {
    role: "employee" as const,
    isAssignee: false,
    hasAssignee: true,
  };

  it("admin can set assigned / in_progress / done", () => {
    for (const next of ["assigned", "in_progress", "done"] as const) {
      expect(canSetStatus({ ...admin, next })).toEqual({ ok: true });
    }
  });
  it("nobody sets 'new' by hand", () => {
    expect(canSetStatus({ ...admin, next: "new" }).ok).toBe(false);
  });
  it("needs an assignee before work starts", () => {
    expect(
      canSetStatus({ ...admin, hasAssignee: false, next: "in_progress" }),
    ).toEqual({
      ok: false,
      error: "needs_assignee",
    });
  });
  it("assignee moves work forward but cannot set 'assigned'", () => {
    expect(canSetStatus({ ...assignee, next: "in_progress" }).ok).toBe(true);
    expect(canSetStatus({ ...assignee, next: "done" }).ok).toBe(true);
    expect(canSetStatus({ ...assignee, next: "assigned" }).ok).toBe(false);
  });
  it("another employee cannot change the status", () => {
    expect(canSetStatus({ ...stranger, next: "done" })).toEqual({
      ok: false,
      error: "forbidden",
    });
  });
});

describe("statusOptions", () => {
  it("offers nothing until someone is assigned", () => {
    expect(statusOptions("admin", false)).toEqual([]);
  });
  it("admin vs employee", () => {
    expect(statusOptions("admin", true)).toEqual([
      "assigned",
      "in_progress",
      "done",
    ]);
    expect(statusOptions("employee", true)).toEqual(["in_progress", "done"]);
  });
});

describe("isOverdue", () => {
  it("past due date and not done → overdue", () => {
    expect(isOverdue("2026-12-01", "in_progress", "2026-12-02")).toBe(true);
  });
  it("due today is not overdue", () => {
    expect(isOverdue("2026-12-02", "new", "2026-12-02")).toBe(false);
  });
  it("done or no date is never overdue", () => {
    expect(isOverdue("2026-12-01", "done", "2026-12-10")).toBe(false);
    expect(isOverdue(null, "new", "2026-12-10")).toBe(false);
  });
});
