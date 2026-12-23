import type { DaySummary } from "@/lib/work-day";

export type SummaryRow = {
  employeeId: string;
  fullName: string;
  position: string;
  daysWorked: number;
  lateCount: number;
  lateMinutes: number;
  minutesInOffice: number;
  minutesOutOfOffice: number;
};

export type DayRow = DaySummary & { date: string; fullName: string };

export type AttendanceReport = {
  from: string;
  to: string;
  generatedAt: Date;
  summary: SummaryRow[];
  days: DayRow[];
};

/** Column headers and sheet names in the user's language. */
export type ReportLabels = {
  sheetSummary: string;
  sheetDays: string;
  period: string;
  generated: string;
  total: string;
  employee: string;
  daysWorked: string;
  lateCount: string;
  hoursInOffice: string;
  hoursOutOfOffice: string;
  date: string;
  checkIn: string;
  checkOut: string;
  lateMinutes: string;
};
