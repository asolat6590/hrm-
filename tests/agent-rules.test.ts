import { describe, expect, it } from "vitest";
import {
  type Candidate,
  checkFree,
  matchByName,
  nameScore,
  normalizeName,
  pickFree,
  resolveName,
  zoneAt,
} from "@/lib/agent/rules";

const people = [
  { fullName: "Азиз Рахимов" },
  { fullName: "Камила Насырова" },
  { fullName: "Нилуфар Юсупова" },
  { fullName: "Тимур Алиев" },
  { fullName: "Шерзод Ташматов" },
];

describe("name search", () => {
  it("Cyrillic and Latin spellings match", () => {
    expect(normalizeName("Азиз Рахимов")).toBe(normalizeName("Aziz Rahimov"));
    expect(normalizeName("Шерзод")).toBe(normalizeName("SHERZOD"));
    expect(nameScore("Нилуфар Юсупова", "yusupova")).toBeGreaterThan(0);
  });
  it("a start of a word is enough; any word order", () => {
    expect(matchByName(people, "аз").map((p) => p.fullName)).toEqual([
      "Азиз Рахимов",
    ]);
    expect(resolveName(people, "Рахимов Азиз")).toMatchObject({ ok: true });
    expect(resolveName(people, "Ташматов").ok).toBe(true);
  });
  it("unknown and ambiguous names", () => {
    expect(resolveName(people, "Бобур")).toEqual({
      ok: false,
      error: "not_found",
    });
    const two = [...people, { fullName: "Азиз Каримов" }];
    const r = resolveName(two, "Азиз");
    expect(r.ok).toBe(false);
    expect(r).toMatchObject({ error: "ambiguous" });
    // A full name is still unique.
    expect(resolveName(two, "Азиз Каримов")).toMatchObject({ ok: true });
  });
});

describe("free employee", () => {
  const c = (
    fullName: string,
    status: Candidate["status"],
    inProgress = 0,
    assigned = 0,
  ): Candidate => ({ id: fullName, fullName, status, inProgress, assigned });

  it("free = in the office and nothing in progress", () => {
    expect(checkFree(c("A", "in_office"))).toEqual({ ok: true });
    expect(checkFree(c("A", "out_of_office"))).toEqual({
      ok: false,
      error: "not_in_office",
    });
    expect(checkFree(c("A", "off_work"))).toMatchObject({ ok: false });
    expect(checkFree(c("A", "in_office", 1))).toEqual({
      ok: false,
      error: "busy",
    });
  });
  it("picks the free one with the fewest waiting requests", () => {
    const picked = pickFree([
      c("Камила", "in_office", 0, 2),
      c("Азиз", "in_office", 0, 1),
      c("Нилуфар", "in_office", 1, 0),
      c("Шерзод", "out_of_office", 0, 0),
    ]);
    expect(picked?.fullName).toBe("Азиз");
  });
  it("nobody free → null", () => {
    expect(pickFree([c("A", "in_office", 1), c("B", "off_work")])).toBeNull();
  });
});

describe("zoneAt", () => {
  const zones = [
    { kind: "open_space", x: 0, y: 0, w: 0.6, h: 1 },
    { kind: "meeting", x: 0.4, y: 0, w: 0.2, h: 0.3 },
    { kind: "kitchen", x: 0.6, y: 0, w: 0.4, h: 0.5 },
  ];
  it("finds the smallest zone around a point", () => {
    expect(zoneAt(zones, 0.5, 0.1)?.kind).toBe("meeting");
    expect(zoneAt(zones, 0.1, 0.8)?.kind).toBe("open_space");
    expect(zoneAt(zones, 0.8, 0.2)?.kind).toBe("kitchen");
    expect(zoneAt(zones, 0.8, 0.9)).toBeNull();
  });
});
