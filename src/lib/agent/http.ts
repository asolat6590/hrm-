import "server-only";
import { NextResponse } from "next/server";
import { bearerMatches } from "@/lib/bearer";

/**
 * Every /api/agent/* route: only with `Authorization: Bearer <AGENT_API_TOKEN>`.
 * Without the key in .env.local nobody gets in.
 */
export function agentGuard(req: Request): NextResponse | null {
  if (!process.env.AGENT_API_TOKEN || process.env.AGENT_API_TOKEN.length < 16) {
    return NextResponse.json(
      { error: "agent_key_not_configured" },
      { status: 503 },
    );
  }
  if (
    !bearerMatches(
      req.headers.get("authorization"),
      process.env.AGENT_API_TOKEN,
    )
  ) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  return null;
}

/** 200 with data, or 4xx for an `{ error }` answer. */
export function agentJson(data: object, errorStatus = 400) {
  const isError = "error" in data;
  return NextResponse.json(data, {
    status: isError ? errorStatus : 200,
    headers: { "Cache-Control": "no-store" },
  });
}
