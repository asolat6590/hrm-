/**
 * Settings of the MCP server. The key lives only in .env.local
 * (AGENT_API_TOKEN) — never in code, config or git.
 */
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

export const ROOT = path.resolve(import.meta.dirname, "..");

/** Reads KEY=value pairs from .env.local without printing anything. */
export function readEnvFile(file = path.join(ROOT, ".env.local")) {
  const values: Record<string, string> = {};
  if (!existsSync(file)) return values;
  for (const line of readFileSync(file, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (!m) continue;
    values[m[1]] = m[2].replace(/^(['"])(.*)\1$/, "$2");
  }
  return values;
}

export function loadConfig() {
  const file = readEnvFile();
  const get = (k: string) => process.env[k] || file[k] || "";
  return {
    key: get("AGENT_API_TOKEN"),
    siteUrl: (get("BETTER_AUTH_URL") || "http://localhost:3000").replace(
      /\/$/,
      "",
    ),
    port: Number(get("MCP_PORT") || 3100),
  };
}

export const MIN_KEY_LENGTH = 16;
