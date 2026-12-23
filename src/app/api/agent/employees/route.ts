import { employeesNow } from "@/lib/agent/data";
import { agentGuard, agentJson } from "@/lib/agent/http";

/** GET /api/agent/employees[?q=name] — where everyone is and their status. */
export async function GET(req: Request) {
  const denied = agentGuard(req);
  if (denied) return denied;
  const q = new URL(req.url).searchParams.get("q")?.trim();
  return agentJson(await employeesNow(q || undefined), 404);
}
