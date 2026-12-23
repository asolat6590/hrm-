import { describe, expect, it } from "vitest";
import { DEFAULT_RULES } from "@/lib/attendance";
import { type DayEvent, hoursMinutes, summarizeDay } from "@/lib/work-day";

// 2026-12-21 is a Monday.
const at = (time: string) => new Date(`2026-12-21T${time}:00+05:00`);
const ev = (
  type: DayEvent["type"],
  time: string,
  reason: DayEvent["reason"] = null,
): DayEvent => ({ type, reason, occurredAt: at(time) });

describe("summarizeDay", () => {
  it("the example: in 9:12, lunch 13:00–14:00, leave 18:00", () => {
    const s = summarizeDay(
      [
        ev("check_in", "09:12"),
        ev("check_out", "13:00", "lunch"),
        ev("check_in", "14:00"),
        ev("check_out", "18:00", "end_of_day"),
      ],
      DEFAULT_RULES,
    );
    expect(s.lateMinutes).toBe(12);
    expect(s.isLate).toBe(true);
    expect(hoursMinutes(s.minutesInOffice)).toEqual({ h: 7, m: 48 });
    expect(hoursMinutes(s.minutesOutOfOffice)).toEqual({ h: 1, m: 0 });
    expect(s.firstCheckIn).toEqual(at("09:12"));
    expect(s.lastCheckOut).toEqual(at("18:00"));
    expect(s.exits).toBe(1);
  });

  it("order of events in the input does not matter", () => {
    const s = summarizeDay(
      [
        ev("check_out", "18:00", "end_of_day"),
        ev("check_in", "14:00"),
        ev("check_in", "09:12"),
        ev("check_out", "13:00", "lunch"),
      ],
      DEFAULT_RULES,
    );
    expect(s.minutesInOffice).toBe(468);
    expect(s.minutesOutOfOffice).toBe(60);
  });

  it("on time, no breaks", () => {
    const s = summarizeDay(
      [ev("check_in", "08:55"), ev("check_out", "18:05", "end_of_day")],
      DEFAULT_RULES,
    );
    expect(s).toMatchObject({
      isLate: false,
      lateMinutes: 0,
      minutesInOffice: 550,
      minutesOutOfOffice: 0,
      exits: 0,
    });
  });

  it("ending the day while out of the office counts the time outside", () => {
    const s = summarizeDay(
      [
        ev("check_in", "09:00"),
        ev("check_out", "15:00", "client_visit"),
        ev("check_out", "17:30", "end_of_day"),
      ],
      DEFAULT_RULES,
    );
    expect(s.minutesInOffice).toBe(360);
    expect(s.minutesOutOfOffice).toBe(150);
    expect(s.lastCheckOut).toEqual(at("17:30"));
  });

  it("an open day is counted up to `until`", () => {
    const s = summarizeDay(
      [ev("check_in", "09:00")],
      DEFAULT_RULES,
      at("11:30"),
    );
    expect(s.minutesInOffice).toBe(150);
    expect(s.lastCheckOut).toBeNull();
  });

  it("several breaks; lateness only from the first check-in", () => {
    const s = summarizeDay(
      [
        ev("check_in", "09:05"),
        ev("check_out", "11:00", "personal"),
        ev("check_in", "11:20"),
        ev("check_out", "13:00", "lunch"),
        ev("check_in", "13:40"),
        ev("check_out", "18:00", "end_of_day"),
      ],
      DEFAULT_RULES,
    );
    expect(s.isLate).toBe(false);
    expect(s.minutesOutOfOffice).toBe(60);
    expect(s.minutesInOffice).toBe(475);
    expect(s.exits).toBe(2);
  });

  it("no events → empty day", () => {
    expect(summarizeDay([], DEFAULT_RULES)).toMatchObject({
      firstCheckIn: null,
      minutesInOffice: 0,
      minutesOutOfOffice: 0,
    });
  });
});
