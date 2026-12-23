import { describe, expect, it } from "vitest";
import { generateOfficeLayout, rng } from "@/lib/office-layout";
import {
  distanceM,
  newIndoorWalker,
  newOutdoorWalker,
  route,
  stepIndoor,
  stepOutdoor,
  walk,
} from "@/lib/simulation";

const { zones, seats } = generateOfficeLayout(2026);
const inRect = (p: { x: number; y: number }) =>
  p.x >= 0 && p.x <= 1 && p.y >= 0 && p.y <= 1;

describe("indoor", () => {
  it("walk never overshoots and ends on the last point", () => {
    const r = walk(
      { x: 0, y: 0 },
      [
        { x: 0.1, y: 0 },
        { x: 0.1, y: 0.1 },
      ],
      0.05,
      1,
    );
    expect(r.pos.x).toBeCloseTo(0.05);
    expect(r.path).toHaveLength(2);
    const done = walk({ x: 0, y: 0 }, [{ x: 0.1, y: 0 }], 5, 1);
    expect(done.pos).toEqual({ x: 0.1, y: 0 });
    expect(done.path).toHaveLength(0);
  });

  it("routes from a side room through the open space", () => {
    const kitchen = zones.find((z) => z.kind === "kitchen");
    const meeting = zones.find((z) => z.kind === "meeting");
    const hall = zones.find((z) => z.kind === "open_space");
    if (!kitchen || !meeting || !hall) throw new Error("plan");
    const from = { x: kitchen.x + kitchen.w / 2, y: kitchen.y + kitchen.h / 2 };
    const to = { x: meeting.x + meeting.w / 2, y: meeting.y + meeting.h / 2 };
    const path = route(from, to, zones);
    expect(path).toHaveLength(3);
    for (const p of path.slice(0, 2)) {
      expect(p.x).toBeGreaterThanOrEqual(hall.x);
      expect(p.x).toBeLessThanOrEqual(hall.x + hall.w);
    }
    expect(path[2]).toEqual(to);
  });

  it("people leave the desk, visit rooms, stay on the plan", () => {
    const rand = rng(7);
    const seat = { x: seats[0].x, y: seats[0].y };
    let w = newIndoorWalker(seat);
    const goals = new Set<string>();
    for (let i = 0; i < 400; i++) {
      w = stepIndoor(w, { seat, zones, aspect: 1000 / 1600, rand });
      goals.add(w.goal);
      expect(inRect(w.pos)).toBe(true);
    }
    expect(goals.has("seat")).toBe(true);
    expect(goals.size).toBeGreaterThanOrEqual(3);
  });
});

describe("outdoor", () => {
  const office = { lat: 41.3111, lng: 69.2797 };
  const client = { lat: 41.326, lng: 69.335 };

  it("drives to the client and stays there", () => {
    const rand = rng(3);
    let w = newOutdoorWalker(office, rand);
    let ticks = 0;
    while (distanceM(w.pos, client) > 25 && ticks < 500) {
      w = stepOutdoor(w, { target: client, rand });
      ticks++;
    }
    expect(ticks).toBeLessThan(500);
    for (let i = 0; i < 10; i++) {
      w = stepOutdoor(w, { target: client, rand });
      expect(distanceM(w.pos, client)).toBeLessThan(25);
    }
  });

  it("random walk keeps moving and stays near the start", () => {
    const rand = rng(11);
    let w = newOutdoorWalker(office, rand);
    let moved = 0;
    for (let i = 0; i < 600; i++) {
      const next = stepOutdoor(w, { target: null, rand });
      moved += distanceM(w.pos, next.pos);
      w = next;
      expect(distanceM(w.pos, office)).toBeLessThan(1600);
    }
    expect(moved).toBeGreaterThan(5000);
  });
});
