/** Rules of the position intake (pure — tests/position-rules.test.ts). */
import type { PositionSource, Status } from "@/db/schema";
import type { RejectReason } from "@/lib/positions-schema";
import { distanceM } from "@/lib/simulation";

const MAX_AGE_MS = 24 * 60 * 60_000;
const MAX_FUTURE_MS = 60_000;

/** Why a report must be refused, or null if it is fine. */
export function checkReport(r: {
  status: Status;
  phoneTracking: boolean;
  kind: "indoor" | "outdoor";
  source: PositionSource;
  checkedInAt: Date | null;
  at: Date;
  now: number;
}): RejectReason | null {
  if (r.status === "off_work") return "off_work";
  if (!r.checkedInAt) return "no_open_day";
  if (r.phoneTracking) {
    // Only the person's own phone, and only real coordinates — in any status.
    if (r.source !== "phone") return "not_allowed";
    if (r.kind !== "outdoor") return "wrong_kind";
    // Nothing from before "Я пришёл".
    if (r.at < r.checkedInAt) return "bad_time";
  } else if (
    (r.kind === "indoor" && r.status !== "in_office") ||
    (r.kind === "outdoor" && r.status !== "out_of_office")
  ) {
    return "wrong_kind";
  }
  const t = r.at.getTime();
  if (t > r.now + MAX_FUTURE_MS || t < r.now - MAX_AGE_MS) return "bad_time";
  return null;
}

/** Path for the map: drops rough points and standing still. */
export function thinTrack(
  points: { lat: number | null; lng: number | null; accuracy: number | null }[],
  minStepM = 10,
  maxAccuracyM = 100,
): [number, number][] {
  const track: [number, number][] = [];
  let last: { lat: number; lng: number } | null = null;
  for (const { lat, lng, accuracy } of points) {
    if (lat == null || lng == null || (accuracy ?? 0) > maxAccuracyM) continue;
    if (last && distanceM(last, { lat, lng }) < minStepM) continue;
    last = { lat, lng };
    track.push([lng, lat]);
  }
  return track;
}
