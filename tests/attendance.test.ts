import { describe, expect, it } from "vitest";
import {
  addMinutesHHMM,
  calcLateness,
  canCheckIn,
  canFinishWork,
  DEFAULT_RULES,
  isoWeekday,
  isPastDeadline,
  tashkentTime,
} from "@/lib/attendance";

// 2026-12-21 is a Monday, 2026-12-19 a Saturday.
const MON = "2026-12-21";
const at = (time: string, date = MON) => new Date(`${date}T${time}+05:00`);

describe("calcLateness (09:00 start, 5 min grace)", () => {
  it.each([
    ["08:40:00", false, 0],
    ["09:00:00", false, 0],
    ["09:04:59", false, 0],
    ["09:05:00", false, 0],
    ["09:05:01", true, 6],
    ["09:06:00", true, 6],
    ["09:30:00", true, 30],
    ["13:15:00", true, 255],
  ])("%s → late=%s, %i min", (time, isLate, lateMinutes) => {
    expect(calcLateness(at(time), DEFAULT_RULES)).toEqual({
      isLate,
      lateMinutes,
    });
  });

  it("is never late on a day off", () => {
    expect(calcLateness(at("11:00:00", "2026-12-19"), DEFAULT_RULES)).toEqual({
      isLate: false,
      lateMinutes: 0,
    });
  });

  it("reads start and grace from settings", () => {
    const rules = {
      ...DEFAULT_RULES,
      workdayStart: "10:00",
      lateGraceMinutes: 10,
    };
    expect(calcLateness(at("10:10:00"), rules).isLate).toBe(false);
    expect(calcLateness(at("10:10:01"), rules)).toEqual({
      isLate: true,
      lateMinutes: 11,
    });
  });

  it("uses the Tashkent clock, not UTC", () => {
    // 04:05:01 UTC = 09:05:01 in Tashkent.
    expect(
      calcLateness(new Date(`${MON}T04:05:01Z`), DEFAULT_RULES).isLate,
    ).toBe(true);
  });
});

describe("helpers", () => {
  it("addMinutesHHMM", () => {
    expect(addMinutesHHMM("09:00", 5)).toBe("09:05");
    expect(addMinutesHHMM("09:58", 5)).toBe("10:03");
    expect(addMinutesHHMM("23:59", 2)).toBe("00:01");
  });

  it("tashkentTime and weekdays", () => {
    expect(tashkentTime(MON, "09:00").toISOString()).toBe(
      "2026-12-21T04:00:00.000Z",
    );
    expect(isoWeekday(MON)).toBe(1);
    expect(isoWeekday("2026-12-20")).toBe(7);
  });

  it("deadline passes only after 09:05:00 on working days", () => {
    expect(isPastDeadline(at("09:05:00"), DEFAULT_RULES)).toBe(false);
    expect(isPastDeadline(at("09:05:01"), DEFAULT_RULES)).toBe(true);
    expect(isPastDeadline(at("15:00:00", "2026-12-19"), DEFAULT_RULES)).toBe(
      false,
    );
  });

  it("status transitions", () => {
    expect(canCheckIn("off_work")).toBe(true);
    expect(canCheckIn("in_office")).toBe(false);
    expect(canFinishWork("in_office")).toBe(true);
    expect(canFinishWork("off_work")).toBe(false);
  });
});
