/**
 * Where a person in the office should be drawn and how to name that spot.
 * Pure — tested in tests/office-place.test.ts.
 */
import type { ZoneKind } from "@/db/schema";
import { zoneAt } from "@/lib/agent/rules";

/** Closer than this to the own seat (share of the plan) = "at the seat". */
export const SEAT_RADIUS = 0.04;

type Point = { x: number; y: number };
type Seat = Point & { code: string; pcCode: string | null };
type Zone = Point & {
  w: number;
  h: number;
  kind: ZoneKind;
  label: string | null;
};

export type OfficeSpot =
  | { type: "seat"; code: string; pcCode: string | null }
  | { type: "zone"; kind: ZoneKind; label: string | null }
  | { type: "unknown" };

/**
 * Own seat first, then the zone around the point. Without a live position the
 * person is shown at their own seat; without a seat either, `point` is null.
 */
export function officeSpot(
  position: Point | null,
  seat: Seat | null,
  zones: Zone[],
): { point: Point | null; spot: OfficeSpot } {
  const point = position ?? (seat ? { x: seat.x, y: seat.y } : null);
  if (!point) return { point: null, spot: { type: "unknown" } };
  if (seat && Math.hypot(point.x - seat.x, point.y - seat.y) < SEAT_RADIUS) {
    return {
      point,
      spot: { type: "seat", code: seat.code, pcCode: seat.pcCode },
    };
  }
  const zone = zoneAt(zones, point.x, point.y);
  return {
    point,
    spot: zone
      ? { type: "zone", kind: zone.kind, label: zone.label }
      : { type: "unknown" },
  };
}

/** One person on the admin's mini-map (GET /api/office/live). */
export type OfficePerson = {
  employeeId: string;
  fullName: string;
  /** Stable number of the employee — picks the dot colour. */
  colorIndex: number;
  point: Point | null;
  spot: OfficeSpot;
  /** ISO time of the last check-in / check-out mark. */
  lastMarkAt: string;
};
