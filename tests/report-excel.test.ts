import ExcelJS from "exceljs";
import { describe, expect, it } from "vitest";
import { DEFAULT_RULES } from "@/lib/attendance";
import { buildAttendanceWorkbook } from "@/lib/reports/excel";
import { parsePeriod, presets } from "@/lib/reports/period";
import type { ReportLabels } from "@/lib/reports/types";
import { summarizeDay } from "@/lib/work-day";

const at = (time: string) => new Date(`2026-12-21T${time}:00+05:00`);
/** Excel duration cell → minutes (ExcelJS reads [h]:mm cells back as dates). */
const minutes = (v: unknown) =>
  v instanceof Date
    ? Math.round((v.getTime() - Date.UTC(1899, 11, 30)) / 60_000)
    : Math.round((v as number) * 1440);

const LABELS: ReportLabels = {
  sheetSummary: "Сводка",
  sheetDays: "По дням",
  period: "Период",
  generated: "Сформирован",
  total: "Итого",
  employee: "Сотрудник",
  daysWorked: "Дней на работе",
  lateCount: "Опозданий",
  hoursInOffice: "Часов в офисе",
  hoursOutOfOffice: "Часов вне офиса",
  date: "Дата",
  checkIn: "Приход",
  checkOut: "Уход",
  lateMinutes: "Опоздание, мин",
};

describe("attendance workbook", () => {
  it("the example day ends up in the file as 12 min / 7:48 / 1:00", async () => {
    const day = summarizeDay(
      [
        { type: "check_in", reason: null, occurredAt: at("09:12") },
        { type: "check_out", reason: "lunch", occurredAt: at("13:00") },
        { type: "check_in", reason: null, occurredAt: at("14:00") },
        { type: "check_out", reason: "end_of_day", occurredAt: at("18:00") },
      ],
      DEFAULT_RULES,
    );
    const buf = await buildAttendanceWorkbook(
      {
        from: "2026-12-21",
        to: "2026-12-21",
        generatedAt: at("19:00"),
        summary: [
          {
            employeeId: "a",
            fullName: "Азиз Рахимов",
            position: "Frontend",
            daysWorked: 1,
            lateCount: 1,
            lateMinutes: 12,
            minutesInOffice: day.minutesInOffice,
            minutesOutOfOffice: day.minutesOutOfOffice,
          },
        ],
        days: [{ date: "2026-12-21", fullName: "Азиз Рахимов", ...day }],
      },
      LABELS,
    );

    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(buf as unknown as ArrayBuffer);
    expect(wb.worksheets.map((w) => w.name)).toEqual(["Сводка", "По дням"]);

    const s = wb.getWorksheet("Сводка") as ExcelJS.Worksheet;
    expect(s.getRow(4).values).toEqual([
      undefined,
      "Сотрудник",
      "Дней на работе",
      "Опозданий",
      "Часов в офисе",
      "Часов вне офиса",
    ]);
    expect(s.getCell("A5").value).toBe("Азиз Рахимов");
    expect(s.getCell("B5").value).toBe(1);
    expect(s.getCell("C5").value).toBe(1);
    expect(minutes(s.getCell("D5").value)).toBe(468); // 7:48
    expect(s.getCell("D5").numFmt).toBe("[h]:mm");
    expect(minutes(s.getCell("E5").value)).toBe(60); // 1:00
    expect(s.getCell("A6").value).toBe("Итого");
    expect(s.views[0]).toMatchObject({ state: "frozen", ySplit: 4 });

    const d = wb.getWorksheet("По дням") as ExcelJS.Worksheet;
    const row = d.getRow(2);
    expect((row.getCell(1).value as Date).toISOString()).toBe(
      "2026-12-21T00:00:00.000Z",
    );
    // Tashkent wall-clock times as Excel shows them.
    expect((row.getCell(3).value as Date).toISOString().slice(11, 16)).toBe(
      "09:12",
    );
    expect((row.getCell(4).value as Date).toISOString().slice(11, 16)).toBe(
      "18:00",
    );
    expect(row.getCell(3).numFmt).toBe("hh:mm");
    expect(row.getCell(5).value).toBe(12);
    expect(minutes(row.getCell(6).value)).toBe(468);
    expect(minutes(row.getCell(7).value)).toBe(60);
    expect(d.autoFilter).toBeTruthy();
  });
});

describe("period", () => {
  it("validates from/to", () => {
    expect(parsePeriod("2026-12-01", "2026-12-31")).toEqual({
      ok: true,
      from: "2026-12-01",
      to: "2026-12-31",
    });
    expect(parsePeriod("2026-12-31", "2026-12-01")).toEqual({
      ok: false,
      error: "from_after_to",
    });
    expect(parsePeriod("2026-02-30", "2026-03-01")).toEqual({
      ok: false,
      error: "bad_date",
    });
    expect(parsePeriod("2025-01-01", "2026-12-31")).toEqual({
      ok: false,
      error: "too_long",
    });
  });
  it("presets", () => {
    const p = presets("2026-12-19"); // Saturday
    expect(p.week).toEqual({ from: "2026-12-14", to: "2026-12-19" });
    expect(p.month).toEqual({ from: "2026-12-01", to: "2026-12-19" });
    expect(p.lastMonth).toEqual({ from: "2026-11-01", to: "2026-11-30" });
  });
});
