"use server";

import { and, eq, ne } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db, schema } from "@/db";
import { ZONE_KINDS } from "@/db/schema";
import { listSeats, type SeatRow } from "@/lib/office-data";
import { generateOfficeLayout } from "@/lib/office-layout";
import { getCurrent } from "@/lib/session";

export type OfficeError =
  "forbidden" | "invalid" | "code_taken" | "pc_taken" | "not_found" | "unknown";
type Result<T = object> =
  ({ ok: true } & T) | { ok: false; error: OfficeError };

const frac = z.number().min(0).max(1);

async function isAdmin() {
  const current = await getCurrent();
  return current?.employee.role === "admin";
}

function done() {
  revalidatePath("/[locale]", "layout");
}

/* ───────────── Seats ───────────── */

const SeatInput = z.object({
  id: z.string().optional(),
  code: z.string().trim().min(1).max(12),
  pcCode: z
    .string()
    .trim()
    .max(20)
    .optional()
    .transform((v) => v || null),
  employeeId: z
    .string()
    .optional()
    .nullable()
    .transform((v) => v || null),
  x: frac,
  y: frac,
});

/** Creates or updates a seat. Returns all seats: assigning a person may free another seat. */
export async function saveSeat(
  input: z.input<typeof SeatInput>,
): Promise<Result<{ seats: SeatRow[]; id: string }>> {
  if (!(await isAdmin())) return { ok: false, error: "forbidden" };
  const parsed = SeatInput.safeParse(input);
  if (!parsed.success) return { ok: false, error: "invalid" };
  const { id, ...data } = parsed.data;

  const sameCode = await db.query.workplaces.findFirst({
    where: id
      ? and(eq(schema.workplaces.code, data.code), ne(schema.workplaces.id, id))
      : eq(schema.workplaces.code, data.code),
  });
  if (sameCode) return { ok: false, error: "code_taken" };
  if (data.pcCode) {
    const samePc = await db.query.workplaces.findFirst({
      where: id
        ? and(
            eq(schema.workplaces.pcCode, data.pcCode),
            ne(schema.workplaces.id, id),
          )
        : eq(schema.workplaces.pcCode, data.pcCode),
    });
    if (samePc) return { ok: false, error: "pc_taken" };
  }
  if (
    data.employeeId &&
    !(await db.query.employees.findFirst({
      where: eq(schema.employees.id, data.employeeId),
    }))
  ) {
    return { ok: false, error: "not_found" };
  }

  try {
    // One person — one seat: free the person's old seat first.
    if (data.employeeId) {
      await db
        .update(schema.workplaces)
        .set({ employeeId: null })
        .where(
          id
            ? and(
                eq(schema.workplaces.employeeId, data.employeeId),
                ne(schema.workplaces.id, id),
              )
            : eq(schema.workplaces.employeeId, data.employeeId),
        );
    }
    let seatId = id;
    if (id) {
      const res = await db
        .update(schema.workplaces)
        .set(data)
        .where(eq(schema.workplaces.id, id))
        .returning({ id: schema.workplaces.id });
      if (res.length === 0) return { ok: false, error: "not_found" };
    } else {
      const [row] = await db
        .insert(schema.workplaces)
        .values(data)
        .returning({ id: schema.workplaces.id });
      seatId = row.id;
    }
    done();
    return { ok: true, seats: await listSeats(), id: seatId as string };
  } catch (err) {
    console.error("saveSeat failed", err);
    return { ok: false, error: "unknown" };
  }
}

export async function moveSeat(
  id: string,
  x: number,
  y: number,
): Promise<Result> {
  if (!(await isAdmin())) return { ok: false, error: "forbidden" };
  const p = z.object({ x: frac, y: frac }).safeParse({ x, y });
  if (!p.success) return { ok: false, error: "invalid" };
  await db
    .update(schema.workplaces)
    .set(p.data)
    .where(eq(schema.workplaces.id, id));
  done();
  return { ok: true };
}

export async function deleteSeat(id: string): Promise<Result> {
  if (!(await isAdmin())) return { ok: false, error: "forbidden" };
  await db.delete(schema.workplaces).where(eq(schema.workplaces.id, id));
  done();
  return { ok: true };
}

/* ───────────── Zones ───────────── */

const ZoneInput = z
  .object({
    id: z.string().optional(),
    kind: z.enum(ZONE_KINDS),
    label: z
      .string()
      .trim()
      .max(60)
      .optional()
      .nullable()
      .transform((v) => v || null),
    x: frac,
    y: frac,
    w: z.number().min(0.01).max(1),
    h: z.number().min(0.01).max(1),
  })
  .refine((z) => z.x + z.w <= 1.0001 && z.y + z.h <= 1.0001);

export async function saveZone(
  input: z.input<typeof ZoneInput>,
): Promise<Result<{ zone: typeof schema.officeZones.$inferSelect }>> {
  if (!(await isAdmin())) return { ok: false, error: "forbidden" };
  const parsed = ZoneInput.safeParse(input);
  if (!parsed.success) return { ok: false, error: "invalid" };
  const { id, ...data } = parsed.data;
  if (id) {
    const [zone] = await db
      .update(schema.officeZones)
      .set(data)
      .where(eq(schema.officeZones.id, id))
      .returning();
    if (!zone) return { ok: false, error: "not_found" };
    done();
    return { ok: true, zone };
  }
  const [zone] = await db.insert(schema.officeZones).values(data).returning();
  done();
  return { ok: true, zone };
}

export async function deleteZone(id: string): Promise<Result> {
  if (!(await isAdmin())) return { ok: false, error: "forbidden" };
  await db.delete(schema.officeZones).where(eq(schema.officeZones.id, id));
  done();
  return { ok: true };
}

/* ───────────── Random plan ───────────── */

/**
 * Replaces all zones and seats with a random layout (11 seats).
 * People keep a seat: they are given the new seats in the old order.
 */
export async function generateRandomPlan(): Promise<
  Result<{
    seats: SeatRow[];
    zones: (typeof schema.officeZones.$inferSelect)[];
  }>
> {
  if (!(await isAdmin())) return { ok: false, error: "forbidden" };
  const old = await listSeats();
  const people = old
    .filter((s) => s.employeeId)
    .map((s) => s.employeeId as string);

  const { zones, seats } = generateOfficeLayout(
    Date.now() % 2147483647,
    Math.max(11, people.length),
  );
  await db.delete(schema.workplaces);
  await db.delete(schema.officeZones);
  await db.insert(schema.officeZones).values(zones);
  await db
    .insert(schema.workplaces)
    .values(seats.map((s, i) => ({ ...s, employeeId: people[i] ?? null })));
  done();
  return {
    ok: true,
    seats: await listSeats(),
    zones: await db.select().from(schema.officeZones),
  };
}
