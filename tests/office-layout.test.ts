import { describe, expect, it } from "vitest";
import {
  generateOfficeLayout,
  nextSeatNumber,
  rectFromPoints,
} from "@/lib/office-layout";

const inside = (
  p: { x: number; y: number },
  z: { x: number; y: number; w: number; h: number },
) => p.x >= z.x && p.x <= z.x + z.w && p.y >= z.y && p.y <= z.y + z.h;

const overlap = (
  a: { x: number; y: number; w: number; h: number },
  b: { x: number; y: number; w: number; h: number },
) =>
  a.x < b.x + b.w - 1e-9 &&
  b.x < a.x + a.w - 1e-9 &&
  a.y < b.y + b.h - 1e-9 &&
  b.y < a.y + a.h - 1e-9;

describe("generateOfficeLayout", () => {
  for (const seed of [1, 2, 42, 777, 2026]) {
    it(`seed ${seed}: 11 seats, required zones, nothing overlaps`, () => {
      const { zones, seats } = generateOfficeLayout(seed);

      expect(seats).toHaveLength(11);
      expect(new Set(seats.map((s) => s.code)).size).toBe(11);
      expect(new Set(seats.map((s) => s.pcCode)).size).toBe(11);
      expect(seats[0]).toMatchObject({ code: "01", pcCode: "ПК-01" });

      const kinds = zones.map((z) => z.kind);
      for (const k of [
        "reception",
        "kitchen",
        "restroom",
        "meeting",
        "director",
        "open_space",
      ]) {
        expect(kinds).toContain(k);
      }

      for (const z of zones) {
        expect(z.x).toBeGreaterThanOrEqual(0);
        expect(z.y).toBeGreaterThanOrEqual(0);
        expect(z.x + z.w).toBeLessThanOrEqual(1);
        expect(z.y + z.h).toBeLessThanOrEqual(1);
      }
      for (let i = 0; i < zones.length; i++) {
        for (let j = i + 1; j < zones.length; j++) {
          expect(
            overlap(zones[i], zones[j]),
            `${zones[i].kind} × ${zones[j].kind}`,
          ).toBe(false);
        }
      }

      // Every seat sits in the open space or the director's room.
      const open = zones.find(
        (z) => z.kind === "open_space",
      ) as (typeof zones)[number];
      const director = zones.find(
        (z) => z.kind === "director",
      ) as (typeof zones)[number];
      for (const s of seats)
        expect(inside(s, open) || inside(s, director)).toBe(true);

      // Seats are far enough apart not to overlap on screen.
      for (let i = 0; i < seats.length; i++) {
        for (let j = i + 1; j < seats.length; j++) {
          const dx = seats[i].x - seats[j].x;
          const dy = (seats[i].y - seats[j].y) / 1.6; // plan is 16:10
          expect(Math.hypot(dx, dy)).toBeGreaterThan(0.045);
        }
      }
    });
  }

  it("same seed → same plan; different seed → different plan", () => {
    expect(generateOfficeLayout(5)).toEqual(generateOfficeLayout(5));
    expect(generateOfficeLayout(5)).not.toEqual(generateOfficeLayout(6));
  });
});

describe("helpers", () => {
  it("nextSeatNumber", () => {
    expect(nextSeatNumber([])).toBe(1);
    expect(nextSeatNumber(["01", "02", "07"])).toBe(8);
    expect(nextSeatNumber(["A-3", "x"])).toBe(4);
  });
  it("rectFromPoints works in any drag direction and clamps", () => {
    expect(rectFromPoints({ x: 0.5, y: 0.6 }, { x: 0.2, y: 0.1 })).toEqual({
      x: 0.2,
      y: 0.1,
      w: 0.3,
      h: 0.5,
    });
    expect(rectFromPoints({ x: -0.2, y: 0.5 }, { x: 0.3, y: 1.4 })).toEqual({
      x: 0,
      y: 0.5,
      w: 0.3,
      h: 0.5,
    });
  });
});
