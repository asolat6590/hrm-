/**
 * Office plan helpers. All coordinates are FRACTIONS of the plan size (0..1),
 * so seats and zones keep their place at any display size.
 * Pure functions — covered by tests/office-layout.test.ts.
 */
import type { ZoneKind } from "@/db/schema";

export type ZoneShape = {
  kind: ZoneKind;
  x: number;
  y: number;
  w: number;
  h: number;
};
export type SeatShape = { code: string; pcCode: string; x: number; y: number };

/** Size of the generated drawing (used as the plan's aspect ratio). */
export const GENERATED_PLAN = { width: 1600, height: 1000 };

/** Small seeded PRNG (mulberry32) — same seed, same plan. */
export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle<T>(items: T[], rand: () => number): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

const round = (n: number) => Math.round(n * 10000) / 10000;

/** Splits a vertical strip into stacked zones with random heights. */
function stack(
  kinds: ZoneKind[],
  x: number,
  w: number,
  top: number,
  height: number,
  gap: number,
  rand: () => number,
): ZoneShape[] {
  const weights = kinds.map(() => 0.8 + rand() * 0.7);
  const total = weights.reduce((a, b) => a + b, 0);
  const free = height - gap * (kinds.length - 1);
  let y = top;
  return kinds.map((kind, i) => {
    const h = (free * weights[i]) / total;
    const zone = { kind, x: round(x), y: round(y), w: round(w), h: round(h) };
    y += h + gap;
    return zone;
  });
}

export const seatCode = (n: number) => String(n).padStart(2, "0");
export const pcCodeFor = (n: number) => `ПК-${seatCode(n)}`;

/**
 * Random office: reception, kitchen and restroom on the left, director's room,
 * meeting room (and maybe one more room) on the right, open space with desks
 * in the middle. One seat is in the director's room, the rest in open space.
 */
export function generateOfficeLayout(seed: number, seatCount = 11) {
  const rand = rng(seed);
  const M = 0.03;
  const gap = 0.015;
  const leftW = 0.18 + rand() * 0.06;
  const rightW = 0.18 + rand() * 0.06;
  const top = M;
  const height = 1 - 2 * M;

  // Reception stays at the bottom-left: that is where the entrance is.
  const left = stack(
    [...shuffle<ZoneKind>(["kitchen", "restroom"], rand), "reception"],
    M,
    leftW,
    top,
    height,
    gap,
    rand,
  );
  const extra = shuffle<ZoneKind>(
    ["lounge", "server", "storage", "quiet"],
    rand,
  ).slice(0, rand() < 0.6 ? 1 : 0);
  const right = stack(
    shuffle<ZoneKind>(["director", "meeting", ...extra], rand),
    1 - M - rightW,
    rightW,
    top,
    height,
    gap,
    rand,
  );
  const open: ZoneShape = {
    kind: "open_space",
    x: round(M + leftW + gap),
    y: round(top),
    w: round(1 - 2 * M - leftW - rightW - 2 * gap),
    h: round(height),
  };
  const zones = [...left, open, ...right];

  // Desks in open space: rows × cols grid, drop random extra spots.
  const openSeats = seatCount - 1;
  const rows = rand() < 0.5 ? 2 : 3;
  const cols = Math.ceil(openSeats / rows);
  // `order` = row-by-row position, so seat numbers go left→right, top→bottom.
  let spots: { x: number; y: number; order: number }[] = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      spots.push({
        x:
          open.x +
          open.w * (0.14 + (0.72 * (c + 0.5)) / cols) +
          (rand() - 0.5) * 0.008,
        y:
          open.y +
          open.h * (0.14 + (0.72 * (r + 0.5)) / rows) +
          (rand() - 0.5) * 0.012,
        order: r * cols + c,
      });
    }
  }
  spots = shuffle(spots, rand)
    .slice(0, openSeats)
    .sort((a, b) => a.order - b.order);

  const director = right.find((z) => z.kind === "director") as ZoneShape;
  spots.push({
    x: director.x + director.w / 2,
    y: director.y + director.h / 2,
    order: Number.MAX_SAFE_INTEGER,
  });

  const seats: SeatShape[] = spots.map((p, i) => ({
    code: seatCode(i + 1),
    pcCode: pcCodeFor(i + 1),
    x: round(p.x),
    y: round(p.y),
  }));
  return { zones, seats };
}

/** Next free seat number, e.g. ["01","02","07"] → 8. */
export function nextSeatNumber(codes: string[]): number {
  const nums = codes
    .map((c) => Number.parseInt(c.replace(/\D/g, ""), 10))
    .filter(Number.isFinite);
  return (nums.length ? Math.max(...nums) : 0) + 1;
}

export const clamp01 = (n: number) => Math.min(1, Math.max(0, n));

/** Normalises a dragged rectangle (any direction) into x, y, w, h inside 0..1. */
export function rectFromPoints(
  a: { x: number; y: number },
  b: { x: number; y: number },
) {
  const x1 = clamp01(Math.min(a.x, b.x));
  const y1 = clamp01(Math.min(a.y, b.y));
  const x2 = clamp01(Math.max(a.x, b.x));
  const y2 = clamp01(Math.max(a.y, b.y));
  return { x: round(x1), y: round(y1), w: round(x2 - x1), h: round(y2 - y1) };
}
