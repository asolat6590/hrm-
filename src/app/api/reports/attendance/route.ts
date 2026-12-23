import { NextResponse } from "next/server";
import { routing } from "@/i18n/routing";
import { getAttendanceReport } from "@/lib/reports/attendance-data";
import { buildAttendanceWorkbook } from "@/lib/reports/excel";
import { reportLabels } from "@/lib/reports/labels";
import { parsePeriod } from "@/lib/reports/period";
import { getCurrent } from "@/lib/session";

/**
 * GET /api/reports/attendance?from=2026-12-01&to=2026-12-31&lang=ru
 * Admin only. Returns office-crm_<from>_<to>.xlsx.
 */
export async function GET(req: Request) {
  const current = await getCurrent();
  if (!current) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  if (current.employee.role !== "admin") {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }

  const url = new URL(req.url);
  const period = parsePeriod(
    url.searchParams.get("from"),
    url.searchParams.get("to"),
  );
  if (!period.ok) {
    return NextResponse.json({ error: period.error }, { status: 400 });
  }
  const lang = url.searchParams.get("lang") ?? routing.defaultLocale;
  const locale = (routing.locales as readonly string[]).includes(lang)
    ? lang
    : routing.defaultLocale;

  const report = await getAttendanceReport(period.from, period.to);
  const file = await buildAttendanceWorkbook(
    report,
    await reportLabels(locale),
  );

  return new NextResponse(new Uint8Array(file), {
    headers: {
      "Content-Type":
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="office-crm_${period.from}_${period.to}.xlsx"`,
      "Cache-Control": "no-store",
    },
  });
}
