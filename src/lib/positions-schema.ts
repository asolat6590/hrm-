/**
 * Format of the single position intake: POST /api/positions.
 * The same format is used by the simulator, real sensors and phones.
 *
 *   { "source": "sensor", "positions": [
 *       { "employeeId": "…", "kind": "indoor",  "x": 0.42, "y": 0.31 },
 *       { "employeeId": "…", "kind": "outdoor", "lat": 41.31, "lng": 69.28, "accuracy": 12 }
 *   ] }
 *
 * x / y are shares of the office plan (0…1, from the top-left corner), so a
 * sensor does not need to know the picture size.
 */
import { z } from "zod";

const common = {
  employeeId: z.string().min(1).max(64),
  /** ISO time of measurement; server time if omitted. */
  recordedAt: z.iso.datetime({ offset: true }).optional(),
};

export const positionReport = z.discriminatedUnion("kind", [
  z.object({
    ...common,
    kind: z.literal("indoor"),
    x: z.number().min(0).max(1),
    y: z.number().min(0).max(1),
  }),
  z.object({
    ...common,
    kind: z.literal("outdoor"),
    lat: z.number().min(-90).max(90),
    lng: z.number().min(-180).max(180),
    accuracy: z.number().min(0).max(100_000).optional(),
  }),
]);

export const positionBatch = z.object({
  /** Ignored for phones (always "phone"). */
  source: z.enum(["simulator", "sensor"]).default("sensor"),
  positions: z.array(positionReport).min(1).max(500),
});

export type PositionReport = z.infer<typeof positionReport>;
export type PositionBatch = z.infer<typeof positionBatch>;

export type RejectReason =
  | "unknown_employee"
  | "not_allowed"
  | "off_work"
  | "no_open_day"
  | "wrong_kind"
  | "bad_time";

/** What GET /api/positions returns for each visible person. */
export type LivePosition = {
  employeeId: string;
  fullName: string;
  status: "in_office" | "out_of_office";
  reason: "lunch" | "client_visit" | "personal" | "end_of_day" | null;
  kind: "indoor" | "outdoor";
  x: number | null;
  y: number | null;
  lat: number | null;
  lng: number | null;
  accuracy: number | null;
  source: "simulator" | "sensor" | "phone";
  /** Followed by phone all day, even while "in office". */
  phoneTracking: boolean;
  recordedAt: string;
  /** For "client_visit": where they are going. */
  target: {
    requestNumber: number;
    clientName: string;
    lat: number;
    lng: number;
  } | null;
};

/** What GET /api/positions/tracked returns for each person followed by phone. */
export type TrackedPerson = {
  employeeId: string;
  fullName: string;
  status: "off_work" | "in_office" | "out_of_office";
  checkInAt: string | null;
  checkOutAt: string | null;
  lastPointAt: string | null;
  accuracy: number | null;
  /** Today's path as [lng, lat]. */
  track: [number, number][];
};
