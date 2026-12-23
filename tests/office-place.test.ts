import { describe, expect, it } from "vitest";
import { officeSpot } from "@/lib/office-place";

const seat = { x: 0.3, y: 0.3, code: "05", pcCode: "ПК-05" };
const zones = [
  { kind: "open_space" as const, label: null, x: 0, y: 0, w: 0.6, h: 1 },
  { kind: "kitchen" as const, label: "Кухня 1", x: 0.6, y: 0, w: 0.4, h: 0.5 },
];

describe("officeSpot", () => {
  it("near the own seat → the seat", () => {
    expect(officeSpot({ x: 0.31, y: 0.31 }, seat, zones).spot).toEqual({
      type: "seat",
      code: "05",
      pcCode: "ПК-05",
    });
  });
  it("away from the seat → the zone", () => {
    expect(officeSpot({ x: 0.8, y: 0.2 }, seat, zones).spot).toEqual({
      type: "zone",
      kind: "kitchen",
      label: "Кухня 1",
    });
  });
  it("no live position → drawn at the own seat", () => {
    expect(officeSpot(null, seat, zones)).toMatchObject({
      point: { x: 0.3, y: 0.3 },
      spot: { type: "seat" },
    });
  });
  it("nothing known → no point; outside all zones → unknown", () => {
    expect(officeSpot(null, null, zones)).toEqual({
      point: null,
      spot: { type: "unknown" },
    });
    expect(officeSpot({ x: 0.9, y: 0.9 }, seat, zones).spot).toEqual({
      type: "unknown",
    });
  });
});
