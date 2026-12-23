import { NextResponse } from "next/server";
import { listPeopleInOffice } from "@/lib/office-live";
import { getCurrent } from "@/lib/session";

/** GET /api/office/live — people in the office for the admin's mini-map. */
export async function GET() {
  const current = await getCurrent();
  if (!current) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  if (current.employee.role !== "admin") {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }
  return NextResponse.json(
    { people: await listPeopleInOffice() },
    { headers: { "Cache-Control": "no-store" } },
  );
}
