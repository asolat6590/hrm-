import { z } from "zod";
import { assignToFree } from "@/lib/agent/data";
import { agentGuard, agentJson } from "@/lib/agent/http";

const body = z.object({
  request: z.coerce.number().int().positive(),
  employee: z.string().trim().min(1).optional(),
});

/**
 * POST /api/agent/requests/assign { request: 1004, employee?: "Азиз" }
 * The agent's only write action: give a request to a free employee in the office.
 */
export async function POST(req: Request) {
  const denied = agentGuard(req);
  if (denied) return denied;
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return agentJson({ error: "bad_request_number" });
  const result = await assignToFree(parsed.data.request, parsed.data.employee);
  const status =
    "error" in result
      ? result.error === "request_not_found" ||
        result.error === "employee_not_found"
        ? 404
        : 409
      : 200;
  return agentJson(result, status);
}
