// Claude Code "headersHelper": prints the Authorization header for the
// office-crm MCP server. The key is read from .env.local (AGENT_API_TOKEN),
// so it is never written into .mcp.json or git.
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

const file = path.resolve(import.meta.dirname, "..", ".env.local");
let key = "";
if (existsSync(file)) {
  for (const line of readFileSync(file, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*AGENT_API_TOKEN\s*=\s*(.*)\s*$/);
    if (m) key = m[1].replace(/^(['"])(.*)\1$/, "$2");
  }
}
process.stdout.write(
  JSON.stringify(key ? { Authorization: `Bearer ${key}` } : {}),
);
