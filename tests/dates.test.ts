import { describe, expect, it } from "vitest";
import { addDaysISO, isValidISODate, todayISO } from "@/lib/dates";

describe("dates", () => {
  it("uses the Tashkent day (UTC+5)", () => {
    // 20:00 UTC on Dec 31 is already Jan 1 in Tashkent.
    expect(todayISO(new Date("2026-12-31T20:00:00Z"))).toBe("2027-01-01");
    expect(todayISO(new Date("2026-12-31T18:59:00Z"))).toBe("2026-12-31");
  });
  it("adds days across month borders", () => {
    expect(addDaysISO("2026-12-30", 3)).toBe("2027-01-02");
    expect(addDaysISO("2026-03-01", -1)).toBe("2026-02-28");
  });
  it("validates dates", () => {
    expect(isValidISODate("2026-02-28")).toBe(true);
    expect(isValidISODate("2026-02-30")).toBe(false);
    expect(isValidISODate("28.02.2026")).toBe(false);
  });
});
