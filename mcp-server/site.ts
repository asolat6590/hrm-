/**
 * Calls the site's agent API (/api/agent/*) with the same key.
 * Network and auth problems become clear Russian messages.
 */
import { SiteError } from "./texts";

export type SiteConfig = { siteUrl: string; key: string };

export async function callSite<T>(
  cfg: SiteConfig,
  pathAndQuery: string,
  init?: { method?: "GET" | "POST"; body?: unknown },
): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${cfg.siteUrl}${pathAndQuery}`, {
      method: init?.method ?? "GET",
      headers: {
        Authorization: `Bearer ${cfg.key}`,
        ...(init?.body ? { "Content-Type": "application/json" } : {}),
      },
      body: init?.body ? JSON.stringify(init.body) : undefined,
      signal: AbortSignal.timeout(20_000),
    });
  } catch (err) {
    const timeout = err instanceof Error && err.name === "TimeoutError";
    throw new SiteError(timeout ? "site_timeout" : "site_down", {
      url: cfg.siteUrl,
    });
  }
  const data = (await res.json().catch(() => null)) as
    | (T & { error?: string })
    | null;
  if (!data) throw new SiteError("site_bad_answer", { status: res.status });
  if (data.error) throw new SiteError(data.error, data);
  if (!res.ok) throw new SiteError("site_bad_answer", { status: res.status });
  return data;
}
