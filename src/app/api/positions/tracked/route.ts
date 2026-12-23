import { NextResponse } from "next/server";
import { listTracked } from "@/lib/positions";
import { getCurrent } from "@/lib/session";

/** GET /api/positions/tracked — people followed by phone, with today's path. */
export async function GET() {
  const current = await getCurrent();
  if (!current) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  if (current.employee.role !== "admin") {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }
  return NextResponse.json(
    { people: await listTracked(), serverTime: new Date().toISOString() },
    { headers: { "Cache-Control": "no-store" } },
  );
}
