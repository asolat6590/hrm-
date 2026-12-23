/**
 * Pure movement rules for the simulator (no database, no network) — tested
 * in tests/simulation.test.ts. One call of a `step…` function = one tick (3 s).
 */
import type { ZoneKind } from "@/db/schema";

export type Rand = () => number;
export type Pt = { x: number; y: number };
export type Rect = {
  kind: ZoneKind;
  x: number;
  y: number;
  w: number;
  h: number;
};
export type LatLng = { lat: number; lng: number };

export const TICK_MS = 3000;

/* ───────────── Indoor: walking around the office plan ───────────── */

/** Where people go when they leave their desk, and how often. */
const INDOOR_GOALS: [ZoneKind | "seat", number][] = [
  ["seat", 40],
  ["kitchen", 14],
  ["meeting", 14],
  ["restroom", 8],
  ["lounge", 7],
  ["reception", 5],
  ["quiet", 4],
  ["director", 3],
  ["storage", 2],
  ["server", 2],
  ["open_space", 1],
];

/** Plan share walked per tick (~4 m in a 30 m office). */
export const INDOOR_STEP = 0.07;

export type IndoorWalker = {
  pos: Pt;
  /** Remaining points to walk through; empty = standing. */
  path: Pt[];
  /** Ticks to stay before choosing the next goal. */
  wait: number;
  goal: ZoneKind | "seat";
};

export function pickWeighted<T>(items: [T, number][], rand: Rand): T {
  const total = items.reduce((s, [, w]) => s + w, 0);
  let r = rand() * total;
  for (const [item, w] of items) {
    r -= w;
    if (r < 0) return item;
  }
  return items[items.length - 1][0];
}

/** Random point inside a zone, away from its walls. */
export function pointInRect(r: Rect, rand: Rand, margin = 0.2): Pt {
  return {
    x: r.x + r.w * (margin + (1 - 2 * margin) * rand()),
    y: r.y + r.h * (margin + (1 - 2 * margin) * rand()),
  };
}

const clampTo = (v: number, lo: number, hi: number) =>
  Math.min(hi, Math.max(lo, v));
const inside = (p: Pt, r: Rect) =>
  p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;

/**
 * Route between two points: leave the current room into the open space
 * (the "corridor"), walk across it, then enter the target room.
 */
export function route(from: Pt, to: Pt, zones: Rect[]): Pt[] {
  const hall = zones.find((z) => z.kind === "open_space");
  if (!hall) return [to];
  const pad = 0.01;
  const toHall = (p: Pt): Pt => ({
    x: clampTo(p.x, hall.x + pad, hall.x + hall.w - pad),
    y: clampTo(p.y, hall.y + pad, hall.y + hall.h - pad),
  });
  const path: Pt[] = [];
  if (!inside(from, hall)) path.push(toHall(from));
  if (!inside(to, hall)) path.push(toHall(to));
  path.push(to);
  return path;
}

/** Move up to `step` along the path. `aspect` = plan height / width. */
export function walk(pos: Pt, path: Pt[], step: number, aspect: number) {
  let left = step;
  let p = pos;
  const rest = [...path];
  while (rest.length > 0 && left > 0) {
    const t = rest[0];
    const dx = t.x - p.x;
    const dy = (t.y - p.y) * aspect;
    const d = Math.hypot(dx, dy);
    if (d <= left) {
      p = t;
      left -= d;
      rest.shift();
    } else {
      p = { x: p.x + (dx / d) * left, y: p.y + ((dy / d) * left) / aspect };
      left = 0;
    }
  }
  return { pos: p, path: rest };
}

export function newIndoorWalker(start: Pt): IndoorWalker {
  return { pos: start, path: [], wait: 0, goal: "seat" };
}

/** One tick for a person in the office. */
export function stepIndoor(
  w: IndoorWalker,
  ctx: { seat: Pt | null; zones: Rect[]; aspect: number; rand: Rand },
): IndoorWalker {
  const { seat, zones, aspect, rand } = ctx;
  if (w.path.length > 0) {
    const moved = walk(
      w.pos,
      w.path,
      INDOOR_STEP * (0.8 + 0.4 * rand()),
      aspect,
    );
    // Arrived: stay a while — longer at the desk.
    const wait =
      moved.path.length > 0
        ? 0
        : w.goal === "seat"
          ? 4 + Math.floor(rand() * 9)
          : 2 + Math.floor(rand() * 5);
    return { ...w, ...moved, wait };
  }
  if (w.wait > 0) return { ...w, wait: w.wait - 1 };

  // Choose the next place (only zones that exist on this plan).
  const available = INDOOR_GOALS.filter(([g]) =>
    g === "seat" ? seat : zones.some((z) => z.kind === g),
  );
  let goal = available.length > 0 ? pickWeighted(available, rand) : "seat";
  // Away from the desk → usually go back to it next.
  if (w.goal !== "seat" && seat && rand() < 0.7) goal = "seat";
  let target: Pt | null = null;
  if (goal === "seat") target = seat;
  else {
    const options = zones.filter((z) => z.kind === goal);
    const zone = options[Math.floor(rand() * options.length)];
    if (zone) target = pointInRect(zone, rand);
  }
  if (!target) return { ...w, wait: 3 };
  return { ...w, goal, path: route(w.pos, target, zones), wait: 0 };
}

/* ───────────── Outdoor: moving around the city ───────────── */

const M_PER_DEG = 111_320;
/** Demo speed-up so a trip takes minutes, not an hour. */
export const SPEEDUP = 4;
/** ~40 km/h by car, ~5 km/h on foot, per 3-second tick (× speed-up). */
export const DRIVE_STEP_M = (40_000 / 3600) * 3 * SPEEDUP;
export const WALK_STEP_M = (5_000 / 3600) * 3 * SPEEDUP;

export function distanceM(a: LatLng, b: LatLng): number {
  const dLat = (b.lat - a.lat) * M_PER_DEG;
  const dLng = (b.lng - a.lng) * M_PER_DEG * Math.cos((a.lat * Math.PI) / 180);
  return Math.hypot(dLat, dLng);
}

export function moveM(p: LatLng, northM: number, eastM: number): LatLng {
  return {
    lat: p.lat + northM / M_PER_DEG,
    lng: p.lng + eastM / (M_PER_DEG * Math.cos((p.lat * Math.PI) / 180)),
  };
}

function moveToward(p: LatLng, t: LatLng, stepM: number): LatLng {
  const d = distanceM(p, t);
  if (d <= stepM) return t;
  const north = (t.lat - p.lat) * M_PER_DEG;
  const east = (t.lng - p.lng) * M_PER_DEG * Math.cos((p.lat * Math.PI) / 180);
  return moveM(p, (north / d) * stepM, (east / d) * stepM);
}

export type OutdoorWalker = {
  pos: LatLng;
  /** Remaining corners of the street route (driving). */
  path: LatLng[];
  /** Direction for a random walk, degrees from north. */
  heading: number;
  /** Where the walk started — walkers stay within reach of it. */
  home: LatLng;
};

export function newOutdoorWalker(start: LatLng, rand: Rand): OutdoorWalker {
  return { pos: start, path: [], heading: rand() * 360, home: start };
}

/**
 * Street-like route: drive along one axis, then the other (city blocks),
 * with a couple of small turns on the way.
 */
export function streetRoute(from: LatLng, to: LatLng, rand: Rand): LatLng[] {
  const latFirst = rand() < 0.5;
  const mid = latFirst
    ? { lat: to.lat, lng: from.lng }
    : { lat: from.lat, lng: to.lng };
  const jog = (a: LatLng, b: LatLng): LatLng => {
    const f = 0.3 + 0.4 * rand();
    return {
      lat: a.lat + (b.lat - a.lat) * f,
      lng: a.lng + (b.lng - a.lng) * f,
    };
  };
  const a = jog(from, mid);
  const b = jog(mid, to);
  // Shift the middle part a little so the line is not perfectly straight.
  const side = (rand() - 0.5) * 300;
  const a2 = latFirst ? moveM(a, 0, side) : moveM(a, side, 0);
  return [
    a2,
    latFirst ? { lat: mid.lat, lng: a2.lng } : { lat: a2.lat, lng: mid.lng },
    b,
    to,
  ];
}

/** One tick for a person out of the office. */
export function stepOutdoor(
  w: OutdoorWalker,
  ctx: { target: LatLng | null; rand: Rand },
): OutdoorWalker {
  const { target, rand } = ctx;

  if (target) {
    // At the client: stand around the entrance.
    if (distanceM(w.pos, target) < 25) {
      return {
        ...w,
        path: [],
        pos: moveM(target, (rand() - 0.5) * 16, (rand() - 0.5) * 16),
      };
    }
    const last = w.path[w.path.length - 1];
    const path =
      last && distanceM(last, target) < 1
        ? w.path
        : streetRoute(w.pos, target, rand);
    let pos = w.pos;
    let left = DRIVE_STEP_M * (0.7 + 0.6 * rand()); // traffic
    const rest = [...path];
    while (rest.length > 0 && left > 0) {
      const d = distanceM(pos, rest[0]);
      if (d <= left) {
        pos = rest.shift() as LatLng;
        left -= d;
      } else {
        pos = moveToward(pos, rest[0], left);
        left = 0;
      }
    }
    return { ...w, pos, path: rest };
  }

  // Lunch / personal: a random walk that stays within ~1.2 km of where it began.
  let heading = w.heading + (rand() - 0.5) * 70;
  if (distanceM(w.pos, w.home) > 1200) {
    const north = (w.home.lat - w.pos.lat) * M_PER_DEG;
    const east =
      (w.home.lng - w.pos.lng) *
      M_PER_DEG *
      Math.cos((w.pos.lat * Math.PI) / 180);
    heading = (Math.atan2(east, north) * 180) / Math.PI;
  }
  const step = WALK_STEP_M * (0.6 + 0.8 * rand());
  const rad = (heading * Math.PI) / 180;
  return {
    ...w,
    path: [],
    heading,
    pos: moveM(w.pos, Math.cos(rad) * step, Math.sin(rad) * step),
  };
}
