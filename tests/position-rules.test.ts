import { describe, expect, it } from "vitest";
import { checkReport, thinTrack } from "@/lib/position-rules";

const checkedInAt = new Date("2026-12-23T09:00:00+05:00");
const now = Date.parse("2026-12-23T12:00:00+05:00");
const base = {
  status: "in_office" as const,
  phoneTracking: true,
  kind: "outdoor" as const,
  source: "phone" as const,
  checkedInAt,
  at: new Date(now),
  now,
};

describe("checkReport", () => {
  it("followed by phone: accepted in the office and out of it", () => {
    expect(checkReport(base)).toBeNull();
    expect(checkReport({ ...base, status: "out_of_office" })).toBeNull();
  });
  it("nothing before check-in or after the end of the day", () => {
    expect(checkReport({ ...base, status: "off_work" })).toBe("off_work");
    expect(checkReport({ ...base, checkedInAt: null })).toBe("no_open_day");
    expect(
      checkReport({ ...base, at: new Date(checkedInAt.getTime() - 1000) }),
    ).toBe("bad_time");
  });
  it("the simulator cannot move a person followed by phone", () => {
    expect(checkReport({ ...base, source: "simulator" })).toBe("not_allowed");
  });
  it("others: coordinates only while out of the office", () => {
    const other = { ...base, phoneTracking: false };
    expect(checkReport(other)).toBe("wrong_kind");
    expect(checkReport({ ...other, status: "out_of_office" })).toBeNull();
    expect(
      checkReport({ ...other, kind: "indoor", source: "sensor" }),
    ).toBeNull();
  });
  it("rejects time from the future", () => {
    expect(checkReport({ ...base, at: new Date(now + 120_000) })).toBe(
      "bad_time",
    );
  });
});

describe("thinTrack", () => {
  it("drops jitter and rough points, keeps [lng, lat]", () => {
    expect(
      thinTrack([
        { lat: 41.31, lng: 69.28, accuracy: 10 },
        { lat: 41.31001, lng: 69.28, accuracy: 10 }, // ~1 m
        { lat: 41.4, lng: 69.3, accuracy: 900 }, // rough
        { lat: 41.311, lng: 69.28, accuracy: null }, // ~110 m
      ]),
    ).toEqual([
      [69.28, 41.31],
      [69.28, 41.311],
    ]);
  });
});
