/**
 * MCP server of Офис-CRM for the AI agent.
 *
 *   pnpm mcp            → http://127.0.0.1:3100/mcp
 *
 * Every request must carry `Authorization: Bearer <AGENT_API_TOKEN>` (the key
 * from .env.local). Without the right key nobody gets in — not even to see
 * the list of tools. The same key is used to call the site (/api/agent/*).
 */
import {
  createServer,
  type IncomingMessage,
  type Server,
  type ServerResponse,
} from "node:http";
import { pathToFileURL } from "node:url";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { bearerMatches } from "../src/lib/bearer";
import { loadConfig, MIN_KEY_LENGTH } from "./env";
import { createMcpServer } from "./tools";

export type ServerConfig = {
  key: string;
  siteUrl: string;
  /** Requests per minute allowed for the key. */
  perMinute?: number;
};

function jsonError(
  res: ServerResponse,
  status: number,
  message: string,
  extraHeaders: Record<string, string> = {},
) {
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    ...extraHeaders,
  });
  res.end(
    JSON.stringify({
      jsonrpc: "2.0",
      error: { code: -32001, message },
      id: null,
    }),
  );
}

export function createHttpServer(cfg: ServerConfig): Server {
  if (cfg.key.length < MIN_KEY_LENGTH) {
    throw new Error("key too short");
  }
  const limit = cfg.perMinute ?? 60;
  let windowStart = Date.now();
  let used = 0;

  return createServer(async (req: IncomingMessage, res: ServerResponse) => {
    const url = new URL(req.url ?? "/", "http://localhost");
    if (url.pathname !== "/mcp") {
      jsonError(res, 404, "Здесь ничего нет. Адрес MCP-сервера: /mcp");
      return;
    }
    // 1. The key — before anything else.
    if (!bearerMatches(req.headers.authorization, cfg.key)) {
      jsonError(
        res,
        401,
        req.headers.authorization
          ? "Неверный ключ. Доступ запрещён."
          : "Нужен ключ: заголовок Authorization: Bearer <AGENT_API_TOKEN>. Без ключа доступ запрещён.",
        { "WWW-Authenticate": 'Bearer realm="office-crm"' },
      );
      return;
    }
    // 2. Not more than `limit` requests a minute.
    if (Date.now() - windowStart > 60_000) {
      windowStart = Date.now();
      used = 0;
    }
    if (++used > limit) {
      jsonError(
        res,
        429,
        `Слишком много запросов: не больше ${limit} в минуту. Подождите минуту.`,
        { "Retry-After": "60" },
      );
      return;
    }
    if (req.method !== "POST") {
      jsonError(res, 405, "Используйте POST (MCP Streamable HTTP).", {
        Allow: "POST",
      });
      return;
    }
    // 3. Stateless MCP: a fresh server for every request.
    const mcp = createMcpServer({ siteUrl: cfg.siteUrl, key: cfg.key });
    const transport = new StreamableHTTPServerTransport({
      sessionIdGenerator: undefined,
      enableJsonResponse: true,
    });
    res.on("close", () => {
      void transport.close();
      void mcp.close();
    });
    try {
      await mcp.connect(transport);
      await transport.handleRequest(req, res);
    } catch (err) {
      console.error("MCP request failed:", err);
      if (!res.headersSent) {
        jsonError(res, 500, "Внутренняя ошибка MCP-сервера.");
      }
    }
  });
}

function main() {
  const cfg = loadConfig();
  if (cfg.key.length < MIN_KEY_LENGTH) {
    console.error(
      `Нет ключа. Впишите в .env.local строку AGENT_API_TOKEN=<случайная строка не короче ${MIN_KEY_LENGTH} символов> и запустите снова.\nСервер без ключа не запускается.`,
    );
    process.exit(1);
  }
  const server = createHttpServer(cfg);
  server.on("error", (err: NodeJS.ErrnoException) => {
    console.error(
      err.code === "EADDRINUSE"
        ? `Порт ${cfg.port} занят. Возможно, MCP-сервер уже запущен, или задайте другой порт: MCP_PORT в .env.local.`
        : `Не удалось запустить сервер: ${err.message}`,
    );
    process.exit(1);
  });
  // Only this computer can connect.
  server.listen(cfg.port, "127.0.0.1", () => {
    console.log(
      `MCP-сервер Офис-CRM: http://127.0.0.1:${cfg.port}/mcp (данные с ${cfg.siteUrl}). Доступ только по ключу.`,
    );
  });
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  main();
}
