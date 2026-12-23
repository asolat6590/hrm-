/**
 * Builds the attendance .xlsx (ExcelJS). Two sheets:
 *  - "Сводка": employee, days at work, times late, hours in / out of office;
 *  - "По дням": date, employee, check-in, check-out, late minutes, hours in / out.
 * Dates and times are real Excel values; durations use [h]:mm, so 468 minutes
 * shows as 7:48 and sums correctly. Header frozen, autofilter on, late rows
 * light red.
 */
import ExcelJS from "exceljs";
import type { AttendanceReport, ReportLabels } from "./types";

const TASHKENT_OFFSET_MS = 5 * 60 * 60_000;
const LATE_FILL: ExcelJS.Fill = {
  type: "pattern",
  pattern: "solid",
  fgColor: { argb: "FFFDE2E2" },
};
const HEADER_FILL: ExcelJS.Fill = {
  type: "pattern",
  pattern: "solid",
  fgColor: { argb: "FF4F46E5" },
};

/**
 * Excel has no time zones: it shows the stored wall-clock time. ExcelJS writes
 * a Date by its UTC fields, so shift the moment to Tashkent wall time.
 */
export const excelTime = (d: Date) =>
  new Date(d.getTime() + TASHKENT_OFFSET_MS);
/** "2026-12-21" → that calendar day at 00:00 (Excel date). */
export const excelDate = (iso: string) => new Date(`${iso}T00:00:00Z`);
/** Minutes → Excel duration (fraction of a day). */
export const excelDuration = (minutes: number) => minutes / 1440;

const ddmmyyyy = (iso: string) => iso.split("-").reverse().join(".");

function styleHeader(row: ExcelJS.Row) {
  row.font = { bold: true, color: { argb: "FFFFFFFF" } };
  row.alignment = { vertical: "middle", wrapText: true };
  row.height = 30;
  row.eachCell((c) => {
    c.fill = HEADER_FILL;
  });
}

function fitColumns(ws: ExcelJS.Worksheet, fromRow: number) {
  ws.columns.forEach((col, i) => {
    let width = 8;
    ws.eachRow((row, n) => {
      if (n < fromRow) return;
      const v = row.getCell(i + 1).value;
      const text =
        v instanceof Date
          ? "00.00.0000"
          : typeof v === "object" && v
            ? "0000:00"
            : String(v ?? "");
      width = Math.max(width, Math.min(45, text.length + 2));
    });
    col.width = width;
  });
}

export async function buildAttendanceWorkbook(
  report: AttendanceReport,
  l: ReportLabels,
): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = "Офис-CRM";
  wb.created = report.generatedAt;

  /* ───── Sheet 1: summary ───── */
  const s = wb.addWorksheet(l.sheetSummary);
  s.getCell("A1").value =
    `${l.period}: ${ddmmyyyy(report.from)} – ${ddmmyyyy(report.to)}`;
  s.getCell("A1").font = { bold: true, size: 13 };
  s.getCell("A2").value = l.generated;
  s.getCell("B2").value = excelTime(report.generatedAt);
  s.getCell("B2").numFmt = "dd.mm.yyyy hh:mm";
  s.getCell("B2").alignment = { horizontal: "left" };

  const HEAD = 4;
  const header = s.getRow(HEAD);
  header.values = [
    l.employee,
    l.daysWorked,
    l.lateCount,
    l.hoursInOffice,
    l.hoursOutOfOffice,
  ];
  styleHeader(header);

  report.summary.forEach((r, i) => {
    const row = s.getRow(HEAD + 1 + i);
    row.values = [
      r.fullName,
      r.daysWorked,
      r.lateCount,
      excelDuration(r.minutesInOffice),
      excelDuration(r.minutesOutOfOffice),
    ];
    row.getCell(4).numFmt = "[h]:mm";
    row.getCell(5).numFmt = "[h]:mm";
    if (r.lateCount > 0) row.getCell(3).fill = LATE_FILL;
  });

  const last = HEAD + report.summary.length;
  if (report.summary.length > 0) {
    const total = s.getRow(last + 1);
    total.getCell(1).value = l.total;
    const sum = (pick: (r: (typeof report.summary)[number]) => number) =>
      report.summary.reduce((acc, r) => acc + pick(r), 0);
    // Cached results, so viewers that do not recalculate still show totals.
    const totals: Record<string, number> = {
      B: sum((r) => r.daysWorked),
      C: sum((r) => r.lateCount),
      D: excelDuration(sum((r) => r.minutesInOffice)),
      E: excelDuration(sum((r) => r.minutesOutOfOffice)),
    };
    for (const col of ["B", "C", "D", "E"]) {
      const cell = s.getCell(`${col}${last + 1}`);
      cell.value = {
        formula: `SUM(${col}${HEAD + 1}:${col}${last})`,
        result: totals[col],
      };
      if (col === "D" || col === "E") cell.numFmt = "[h]:mm";
    }
    total.font = { bold: true };
    total.border = { top: { style: "thin" } };
  }
  s.views = [{ state: "frozen", ySplit: HEAD }];
  s.autoFilter = {
    from: { row: HEAD, column: 1 },
    to: { row: Math.max(last, HEAD), column: 5 },
  };
  fitColumns(s, HEAD);
  s.getColumn(1).width = Math.max(s.getColumn(1).width ?? 0, 24);

  /* ───── Sheet 2: per day ───── */
  const d = wb.addWorksheet(l.sheetDays);
  const dh = d.getRow(1);
  dh.values = [
    l.date,
    l.employee,
    l.checkIn,
    l.checkOut,
    l.lateMinutes,
    l.hoursInOffice,
    l.hoursOutOfOffice,
  ];
  styleHeader(dh);
  report.days.forEach((r, i) => {
    const row = d.getRow(2 + i);
    row.values = [
      excelDate(r.date),
      r.fullName,
      r.firstCheckIn ? excelTime(r.firstCheckIn) : null,
      r.lastCheckOut ? excelTime(r.lastCheckOut) : null,
      r.lateMinutes,
      excelDuration(r.minutesInOffice),
      excelDuration(r.minutesOutOfOffice),
    ];
    row.getCell(1).numFmt = "dd.mm.yyyy";
    row.getCell(3).numFmt = "hh:mm";
    row.getCell(4).numFmt = "hh:mm";
    row.getCell(6).numFmt = "[h]:mm";
    row.getCell(7).numFmt = "[h]:mm";
    if (r.isLate) {
      for (let c = 1; c <= 7; c++) row.getCell(c).fill = LATE_FILL;
    }
  });
  d.views = [{ state: "frozen", ySplit: 1 }];
  d.autoFilter = {
    from: { row: 1, column: 1 },
    to: { row: Math.max(1, report.days.length + 1), column: 7 },
  };
  fitColumns(d, 1);
  d.getColumn(2).width = Math.max(d.getColumn(2).width ?? 0, 22);

  return Buffer.from(await wb.xlsx.writeBuffer());
}
