import { attendanceFor } from "@/lib/agent/data";
import { agentGuard, agentJson } from "@/lib/agent/http";

/** GET /api/agent/attendance?from=&to=[&employee=] — arrivals and departures. */
export async function GET(req: Request) {
  const denied = agentGuard(req);
  if (denied) return denied;
  const p = new URL(req.url).searchParams;
  const result = await attendanceFor(
    p.get("from"),
    p.get("to"),
    p.get("employee"),
  );
  const notFound =
    "error" in result && String(result.error).startsWith("employee_not");
  return agentJson(result, notFound ? 404 : 400);
}
