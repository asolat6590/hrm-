import "server-only";
import { and, eq, inArray, isNull, ne } from "drizzle-orm";
import { db, schema } from "@/db";
import { isWorkingDay, lateDeadline } from "@/lib/attendance";
import { closeStaleDays, getSettings } from "@/lib/attendance-server";
import { isValidISODate, tashkentHHMM, todayISO } from "@/lib/dates";
import { visitTargets } from "@/lib/positions";
import { getAttendanceReport } from "@/lib/reports/attendance-data";
import { parsePeriod } from "@/lib/reports/period";
import { statusAfterAssign } from "@/lib/request-rules";
import {
  type Candidate,
  checkFree,
  matchByName,
  pickFree,
  resolveName,
  zoneAt,
} from "./rules";

/**
 * Data for the AI agent (/api/agent/*). Answers are plain JSON with codes,
 * not UI text: the MCP server turns them into sentences.
 */

export type AgentError = { error: string; [key: string]: unknown };

const hhmm = (d: Date | null | undefined) => (d ? tashkentHHMM(d) : null);

/** Requests per assignee: in progress / assigned (open ones only). */
async function requestLoad() {
  const rows = await db
    .select({
      assigneeId: schema.requests.assigneeId,
      number: schema.requests.number,
      status: schema.requests.status,
    })
    .from(schema.requests)
    .where(inArray(schema.requests.status, ["assigned", "in_progress"]));
  const load = new Map<string, { inProgress: number[]; assigned: number[] }>();
  for (const r of rows) {
    if (!r.assigneeId) continue;
    const l = load.get(r.assigneeId) ?? { inProgress: [], assigned: [] };
    (r.status === "in_progress" ? l.inProgress : l.assigned).push(r.number);
    load.set(r.assigneeId, l);
  }
  return load;
}

/** Where everyone is now and in what status. `query` — filter by name. */
export async function employeesNow(query?: string) {
  await closeStaleDays();
  const people = await db
    .select({
      id: schema.employees.id,
      fullName: schema.employees.fullName,
      position: schema.employees.position,
      phone: schema.employees.phone,
      status: schema.employees.status,
      reason: schema.employees.statusReason,
      since: schema.employees.statusChangedAt,
    })
    .from(schema.employees)
    .where(
      and(
        eq(schema.employees.isActive, true),
        eq(schema.employees.role, "employee"),
      ),
    )
    .orderBy(schema.employees.fullName);

  const chosen = query ? matchByName(people, query) : people;
  if (query && chosen.length === 0) {
    return {
      error: "employee_not_found",
      query,
      known: people.map((p) => p.fullName),
    } satisfies AgentError;
  }
  const ids = chosen.map((p) => p.id);
  if (ids.length === 0) return { serverTime: new Date(), employees: [] };

  const [positions, seats, zones, days, load] = await Promise.all([
    db
      .select()
      .from(schema.employeePositions)
      .where(inArray(schema.employeePositions.employeeId, ids)),
    db.select().from(schema.workplaces),
    db.select().from(schema.officeZones),
    db
      .select()
      .from(schema.workDays)
      .where(
        and(
          eq(schema.workDays.date, todayISO()),
          inArray(schema.workDays.employeeId, ids),
        ),
      ),
    requestLoad(),
  ]);
  const visiting = chosen
    .filter((p) => p.status === "out_of_office" && p.reason === "client_visit")
    .map((p) => p.id);
  const targets = await visitTargets(visiting);
  const posBy = new Map(positions.map((p) => [p.employeeId, p]));
  const seatBy = new Map(
    seats.filter((s) => s.employeeId).map((s) => [s.employeeId, s]),
  );
  const dayBy = new Map(days.map((d) => [d.employeeId, d]));

  const employees = chosen.map((p) => {
    const pos = posBy.get(p.id);
    const seat = seatBy.get(p.id);
    const day = dayBy.get(p.id);
    let place: Record<string, unknown> | null = null;
    if (p.status === "in_office") {
      const zone =
        pos?.kind === "indoor" && pos.x != null && pos.y != null
          ? zoneAt(zones, pos.x, pos.y)
          : null;
      const atSeat =
        !!seat &&
        pos?.kind === "indoor" &&
        Math.hypot((pos.x ?? 0) - seat.x, (pos.y ?? 0) - seat.y) < 0.04;
      place = {
        kind: "office",
        atOwnSeat: atSeat,
        zone: zone ? { kind: zone.kind, label: zone.label } : null,
        updatedAt: hhmm(pos?.recordedAt),
      };
    } else if (p.status === "out_of_office") {
      const target = targets.get(p.id);
      place = {
        kind: "city",
        lat: pos?.kind === "outdoor" ? pos.lat : null,
        lng: pos?.kind === "outdoor" ? pos.lng : null,
        updatedAt: pos?.kind === "outdoor" ? hhmm(pos.recordedAt) : null,
        visit: target
          ? { requestNumber: target.requestNumber, client: target.clientName }
          : null,
      };
    }
    const l = load.get(p.id);
    return {
      name: p.fullName,
      position: p.position,
      phone: p.phone,
      status: p.status,
      reason: p.status === "out_of_office" ? p.reason : null,
      since: hhmm(p.since),
      seat: seat ? { code: seat.code, pc: seat.pcCode } : null,
      place,
      today: day
        ? {
            checkIn: hhmm(day.firstCheckIn),
            checkOut: hhmm(day.lastCheckOut),
            lateMinutes: day.lateMinutes,
          }
        : null,
      requests: {
        inProgress: l?.inProgress ?? [],
        assigned: l?.assigned ?? [],
      },
    };
  });
  return { serverTime: hhmm(new Date()), employees };
}

/** Who was late on a date (default today) and by how many minutes. */
export async function lateOn(date = todayISO()) {
  if (!isValidISODate(date)) return { error: "bad_date", date };
  const today = todayISO();
  if (date > today) return { error: "future_date", date };
  await closeStaleDays();
  const rules = await getSettings();
  const deadline = lateDeadline(date, rules);

  const people = await db
    .select({
      id: schema.employees.id,
      fullName: schema.employees.fullName,
    })
    .from(schema.employees)
    .where(
      and(
        eq(schema.employees.isActive, true),
        eq(schema.employees.role, "employee"),
      ),
    )
    .orderBy(schema.employees.fullName);
  const days = await db
    .select()
    .from(schema.workDays)
    .where(eq(schema.workDays.date, date));
  const dayBy = new Map(days.map((d) => [d.employeeId, d]));

  const late = people
    .map((p) => ({ p, d: dayBy.get(p.id) }))
    .filter((x) => x.d?.isLate)
    .sort((a, b) => (b.d?.lateMinutes ?? 0) - (a.d?.lateMinutes ?? 0))
    .map(({ p, d }) => ({
      name: p.fullName,
      checkIn: hhmm(d?.firstCheckIn),
      lateMinutes: d?.lateMinutes ?? 0,
    }));
  // Not checked in yet — only meaningful once the grace time has passed.
  const workingDay = isWorkingDay(date, rules);
  const deadlinePassed =
    workingDay && (date < today || Date.now() > deadline.getTime());
  const notCheckedIn = deadlinePassed
    ? people.filter((p) => !dayBy.has(p.id)).map((p) => p.fullName)
    : [];

  return {
    date,
    workingDay,
    workdayStart: rules.workdayStart,
    graceMinutes: rules.lateGraceMinutes,
    late,
    onTime: people
      .filter((p) => dayBy.has(p.id) && !dayBy.get(p.id)?.isLate)
      .map((p) => p.fullName),
    notCheckedIn,
  };
}

const minutesText = (m: number) =>
  `${Math.floor(m / 60)}:${String(m % 60).padStart(2, "0")}`;

/** Arrivals and departures for a period (like the Excel report). */
export async function attendanceFor(
  from: string | null,
  to: string | null,
  employee?: string | null,
) {
  const period = parsePeriod(from, to);
  if (!period.ok) return { error: period.error, from, to };
  const report = await getAttendanceReport(period.from, period.to);

  let summary = report.summary;
  let days = report.days;
  if (employee) {
    const found = resolveName(summary, employee);
    if (!found.ok) {
      return found.error === "ambiguous"
        ? {
            error: "employee_ambiguous",
            query: employee,
            matches: found.matches.map((m) => m.fullName),
          }
        : {
            error: "employee_not_found",
            query: employee,
            known: summary.map((s) => s.fullName),
          };
    }
    summary = [found.person];
    days = days.filter((d) => d.fullName === found.person.fullName);
  }

  const LIMIT = 400;
  return {
    from: period.from,
    to: period.to,
    summary: summary.map((s) => ({
      name: s.fullName,
      daysWorked: s.daysWorked,
      lateCount: s.lateCount,
      lateMinutes: s.lateMinutes,
      inOffice: minutesText(s.minutesInOffice),
      outOfOffice: minutesText(s.minutesOutOfOffice),
    })),
    days: days.slice(0, LIMIT).map((d) => ({
      date: d.date,
      name: d.fullName,
      checkIn: hhmm(d.firstCheckIn),
      checkOut: hhmm(d.lastCheckOut),
      lateMinutes: d.lateMinutes,
      inOffice: minutesText(d.minutesInOffice),
      outOfOffice: minutesText(d.minutesOutOfOffice),
    })),
    daysTotal: days.length,
    daysTruncated: days.length > LIMIT,
  };
}

/**
 * Assigns a request to a free employee in the office: the one named, or —
 * without a name — the free one with the fewest waiting requests.
 */
export async function assignToFree(requestNumber: number, employee?: string) {
  const [req] = await db
    .select({
      id: schema.requests.id,
      number: schema.requests.number,
      status: schema.requests.status,
      description: schema.requests.description,
      dueDate: schema.requests.dueDate,
      assigneeId: schema.requests.assigneeId,
      clientName: schema.clients.name,
      clientAddress: schema.clients.address,
    })
    .from(schema.requests)
    .innerJoin(schema.clients, eq(schema.clients.id, schema.requests.clientId))
    .where(eq(schema.requests.number, requestNumber));
  if (!req) return { error: "request_not_found", request: requestNumber };
  if (req.status === "done") {
    return { error: "request_done", request: requestNumber };
  }
  if (req.assigneeId) {
    const who = await db.query.employees.findFirst({
      where: eq(schema.employees.id, req.assigneeId),
    });
    return {
      error: "already_assigned",
      request: requestNumber,
      assignee: who?.fullName ?? null,
      status: req.status,
    };
  }

  const people = await db
    .select({
      id: schema.employees.id,
      fullName: schema.employees.fullName,
      status: schema.employees.status,
      reason: schema.employees.statusReason,
    })
    .from(schema.employees)
    .where(
      and(
        eq(schema.employees.isActive, true),
        eq(schema.employees.role, "employee"),
      ),
    );
  const load = await requestLoad();
  const candidates: (Candidate & { reason: string | null })[] = people.map(
    (p) => ({
      ...p,
      inProgress: load.get(p.id)?.inProgress.length ?? 0,
      assigned: load.get(p.id)?.assigned.length ?? 0,
    }),
  );

  let chosen: Candidate;
  if (employee) {
    const found = resolveName(candidates, employee);
    if (!found.ok) {
      return found.error === "ambiguous"
        ? {
            error: "employee_ambiguous",
            query: employee,
            matches: found.matches.map((m) => m.fullName),
          }
        : {
            error: "employee_not_found",
            query: employee,
            known: candidates.map((c) => c.fullName),
          };
    }
    const free = checkFree(found.person);
    if (!free.ok) {
      return free.error === "busy"
        ? {
            error: "employee_busy",
            employee: found.person.fullName,
            inProgress: load.get(found.person.id)?.inProgress ?? [],
          }
        : {
            error: "employee_not_in_office",
            employee: found.person.fullName,
            status: found.person.status,
            reason: found.person.reason,
          };
    }
    chosen = found.person;
  } else {
    const free = pickFree(candidates);
    if (!free) {
      return {
        error: "no_free_employee",
        request: requestNumber,
        inOfficeBusy: candidates
          .filter((c) => c.status === "in_office")
          .map((c) => c.fullName),
      };
    }
    chosen = free;
  }

  const status = statusAfterAssign(req.status, chosen.id);
  // Guard against a race: assign only if still unassigned.
  const updated = await db
    .update(schema.requests)
    .set({ assigneeId: chosen.id, status })
    .where(
      and(
        eq(schema.requests.id, req.id),
        ne(schema.requests.status, "done"),
        isNull(schema.requests.assigneeId),
      ),
    )
    .returning({ id: schema.requests.id });
  if (updated.length === 0) {
    return { error: "already_assigned", request: requestNumber };
  }
  return {
    request: {
      number: req.number,
      client: req.clientName,
      address: req.clientAddress,
      description: req.description,
      dueDate: req.dueDate,
      status,
    },
    employee: chosen.fullName,
    waitingRequestsBefore: chosen.assigned,
  };
}
