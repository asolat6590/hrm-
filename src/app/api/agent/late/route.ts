import { lateOn } from "@/lib/agent/data";
import { agentGuard, agentJson } from "@/lib/agent/http";

/** GET /api/agent/late[?date=YYYY-MM-DD] — who was late and by how much. */
export async function GET(req: Request) {
  const denied = agentGuard(req);
  if (denied) return denied;
  const date = new URL(req.url).searchParams.get("date")?.trim();
  return agentJson(await lateOn(date || undefined));
}
