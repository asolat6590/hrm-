/**
 * HTTPS entrance for phones. Phones give their location only to HTTPS pages,
 * and `pnpm dev` serves plain HTTP on this computer.
 *
 *   pnpm phone   →  https://<address of this computer>:3443  →  the site
 *
 * The certificate is made here and kept in data/phone (git-ignored), so the
 * phone shows a warning once. The site sees requests as if made to its own
 * address: only this proxy's own Origin is translated, foreign ones are passed
 * on unchanged, so the site's cross-site checks keep working.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import http, {
  type IncomingHttpHeaders,
  type IncomingMessage,
} from "node:http";
import https from "node:https";
import { networkInterfaces } from "node:os";
import path from "node:path";
import { generate } from "selfsigned";

const DIR = path.join(process.cwd(), "data", "phone");

export function localAddresses(): string[] {
  return Object.values(networkInterfaces())
    .flatMap((list) => list ?? [])
    .filter(
      (a) =>
        a.family === "IPv4" && !a.internal && !a.address.startsWith("169.254."),
    )
    .map((a) => a.address);
}

/** Reuses the saved certificate while the computer's addresses are the same. */
async function certificate(ips: string[]) {
  const file = path.join(DIR, "certificate.json");
  if (existsSync(file)) {
    const saved = JSON.parse(readFileSync(file, "utf8"));
    if (
      saved.ips?.join() === ips.join() &&
      saved.expires > Date.now() + 86_400_000
    )
      return saved as { key: string; cert: string };
  }
  const expires = Date.now() + 365 * 86_400_000;
  const pems = await generate([{ name: "commonName", value: "office-crm" }], {
    keySize: 2048,
    algorithm: "sha256",
    notAfterDate: new Date(expires),
    extensions: [
      { name: "extKeyUsage", serverAuth: true },
      {
        name: "subjectAltName",
        altNames: [
          { type: 2, value: "localhost" },
          { type: 7, ip: "127.0.0.1" },
          ...ips.map((ip) => ({ type: 7 as const, ip })),
        ],
      },
    ],
  });
  mkdirSync(DIR, { recursive: true });
  const saved = { ips, expires, key: pems.private, cert: pems.cert };
  writeFileSync(file, JSON.stringify(saved), { mode: 0o600 });
  return saved;
}

/** Request headers for the site: this proxy's address → the site's address. */
export function siteHeaders(req: IncomingMessage, site: URL) {
  const own = `https://${req.headers.host}`;
  const headers: IncomingHttpHeaders = { ...req.headers, host: site.host };
  delete headers["x-forwarded-host"];
  delete headers["x-forwarded-proto"];
  if (headers.origin === own) headers.origin = site.origin;
  if (headers.referer?.startsWith(`${own}/`))
    headers.referer = site.origin + headers.referer.slice(own.length);
  // Behind the tunnel: the visitor's real address for the login attempt limit.
  delete headers["x-forwarded-for"];
  const visitor = req.headers["cf-connecting-ip"];
  if (typeof visitor === "string") headers["x-forwarded-for"] = visitor;
  return headers;
}

/** Developer tools of `next dev` (source code, opening files on this PC). */
export const isDevTool = (url = "") => /^\/+(__next|_next\/mcp)/i.test(url);

/**
 * With `tls` — for phones in the same Wi-Fi. Without it — for the Cloudflare
 * tunnel, which does HTTPS itself; developer tools are closed there.
 */
export function createPhoneProxy(
  site: URL,
  tls: { key: string; cert: string } | null,
) {
  const handler: http.RequestListener = (req, res) => {
    if (!tls && isDevTool(req.url)) {
      res.writeHead(404).end();
      return;
    }
    const up = http.request(
      site,
      {
        path: req.url,
        method: req.method,
        headers: siteHeaders(req, site),
      },
      (answer) => {
        const headers = { ...answer.headers };
        // Redirects must keep the phone on the HTTPS address.
        if (headers.location?.startsWith(site.origin))
          headers.location = headers.location.slice(site.origin.length) || "/";
        res.writeHead(answer.statusCode ?? 502, headers);
        answer.pipe(res);
      },
    );
    up.on("error", () => {
      if (res.headersSent) return res.destroy();
      res.writeHead(502, { "Content-Type": "text/plain; charset=utf-8" });
      res.end("Сайт не отвечает. Запустите на компьютере: pnpm dev");
    });
    res.on("close", () => up.destroy());
    req.pipe(up);
  };
  const server = tls
    ? https.createServer(tls, handler)
    : http.createServer(handler);

  // WebSocket of `next dev`.
  server.on("upgrade", (req, socket, head) => {
    const up = http.request(site, {
      path: req.url,
      headers: siteHeaders(req, site),
    });
    up.on("upgrade", (answer, upstream, upHead) => {
      const lines = [];
      for (let i = 0; i < answer.rawHeaders.length; i += 2)
        lines.push(`${answer.rawHeaders[i]}: ${answer.rawHeaders[i + 1]}`);
      socket.write(
        `HTTP/1.1 101 Switching Protocols\r\n${lines.join("\r\n")}\r\n\r\n`,
      );
      if (upHead.length) socket.write(upHead);
      if (head.length) upstream.write(head);
      upstream.on("error", () => socket.destroy());
      socket.on("error", () => upstream.destroy());
      upstream.pipe(socket).pipe(upstream);
    });
    up.on("response", () => socket.destroy());
    up.on("error", () => socket.destroy());
    up.end();
  });
  return server;
}

async function main() {
  const site = new URL(process.env.BETTER_AUTH_URL || "http://localhost:3000");
  if (site.protocol !== "http:") {
    console.log(`Сайт уже работает по HTTPS: ${site.origin}`);
    return;
  }
  const port = Number(process.env.PHONE_PORT || 3443);
  const ips = localAddresses();
  const server = createPhoneProxy(site, await certificate(ips));
  server.on("error", (err: NodeJS.ErrnoException) => {
    console.error(
      err.code === "EADDRINUSE"
        ? `Порт ${port} занят: возможно, вход для телефона уже запущен.`
        : `Не удалось запустить: ${err.message}`,
    );
    process.exit(1);
  });
  server.listen(port, () => {
    console.log("Откройте на телефоне (в той же сети Wi-Fi):");
    for (const ip of ips) console.log(`  https://${ip}:${port}`);
    console.log(
      "Телефон один раз предупредит о сертификате — он сделан на этом компьютере.\nОстановить: Ctrl+C.",
    );
  });
}

if (process.argv[1]?.replaceAll("\\", "/").endsWith("scripts/phone-proxy.ts"))
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
