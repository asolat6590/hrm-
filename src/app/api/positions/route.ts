import { NextResponse } from "next/server";
import { bearerMatches } from "@/lib/bearer";
import { ingestPositions, listLivePositions } from "@/lib/positions";
import { positionBatch } from "@/lib/positions-schema";
import { getCurrent } from "@/lib/session";

/**
 * One shared intake for positions.
 *  - Devices (simulator, office sensors, trackers): header
 *    `Authorization: Bearer <POSITIONS_API_TOKEN>` — may report anyone.
 *  - Phones: the employee's own login session — may report only themselves.
 * GET returns current positions for the office plan and the city map.
 */

function deviceAuthorized(req: Request): boolean {
  return bearerMatches(
    req.headers.get("authorization"),
    process.env.POSITIONS_API_TOKEN,
  );
}

export async function POST(req: Request) {
  const device = deviceAuthorized(req);
  const current = device ? null : await getCurrent();
  if (!device && !current) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const body = await req.json().catch(() => null);
  const parsed = positionBatch.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "invalid", issues: parsed.error.issues.slice(0, 5) },
      { status: 400 },
    );
  }

  const result = await ingestPositions(
    parsed.data.positions,
    device
      ? { source: parsed.data.source }
      : { source: "phone", onlyEmployeeId: current?.employee.id },
  );
  return NextResponse.json(result, {
    headers: { "Cache-Control": "no-store" },
  });
}

export async function GET() {
  const current = await getCurrent();
  if (!current) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const positions = await listLivePositions(current.employee);
  return NextResponse.json(
    { positions, serverTime: new Date().toISOString() },
    { headers: { "Cache-Control": "no-store" } },
  );
}
