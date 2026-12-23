/**
 * Opens the site to the internet through a free Cloudflare quick tunnel
 * (no account, no key). For checking the app on a phone anywhere.
 *
 *   pnpm dev      in one window
 *   pnpm tunnel   in another: prints https://….trycloudflare.com and a QR code
 *
 * While it runs, anyone with the address can see the login page. Ctrl+C closes
 * it; the next start gives a new address.
 */
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { Resolver } from "node:dns/promises";
import { existsSync, mkdirSync, renameSync, writeFileSync } from "node:fs";
import type { AddressInfo } from "node:net";
import path from "node:path";
import QRCode from "qrcode";
import { createPhoneProxy } from "./phone-proxy";

// Official release, checked by its published SHA-256.
const VERSION = "2026.12.2";
const SHA256 =
  "6957105acaf646bd45a85f651057bde93738a7124dc41d6324f8abfe530a7264";
const URL_WINDOWS = `https://github.com/cloudflare/cloudflared/releases/download/${VERSION}/cloudflared-windows-amd64.exe`;

async function cloudflared(): Promise<string> {
  if (process.platform !== "win32" || process.arch !== "x64")
    return "cloudflared"; // must be installed in the system
  const file = path.join(
    process.cwd(),
    "data",
    "tools",
    `cloudflared-${VERSION}.exe`,
  );
  if (existsSync(file)) return file;
  console.log("Скачиваю cloudflared с официальной страницы (56 МБ, один раз)…");
  const res = await fetch(URL_WINDOWS);
  if (!res.ok) throw new Error(`Не удалось скачать cloudflared: ${res.status}`);
  const bytes = Buffer.from(await res.arrayBuffer());
  if (createHash("sha256").update(bytes).digest("hex") !== SHA256)
    throw new Error("Файл cloudflared повреждён или подменён — не запускаю.");
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(`${file}.part`, bytes);
  renameSync(`${file}.part`, file);
  return file;
}

/**
 * A new address appears in DNS after some seconds. Whoever asks too early gets
 * "no such name", and routers remember that answer — so ask Cloudflare's own
 * DNS and show the address only when it exists.
 */
async function waitForDns(host: string) {
  const dns = new Resolver();
  dns.setServers(["1.1.1.1", "1.0.0.1"]);
  for (let i = 0; i < 30; i++) {
    try {
      if ((await dns.resolve4(host)).length > 0) return;
    } catch {
      // not there yet
    }
    await new Promise((r) => setTimeout(r, 1000));
  }
}

async function main() {
  const site = new URL(process.env.BETTER_AUTH_URL || "http://localhost:3000");
  try {
    await fetch(new URL("/ru/login", site), {
      signal: AbortSignal.timeout(30_000),
    });
  } catch {
    throw new Error(
      "Сайт не отвечает. Сначала запустите в другом окне: pnpm dev",
    );
  }

  const bin = await cloudflared();
  const proxy = createPhoneProxy(site, null);
  await new Promise<void>((ok) => proxy.listen(0, "127.0.0.1", ok));
  const { port } = proxy.address() as AddressInfo;

  console.log("Открываю туннель…");
  const child = spawn(
    bin,
    ["tunnel", "--no-autoupdate", "--url", `http://127.0.0.1:${port}`],
    { stdio: ["ignore", "ignore", "pipe"], windowsHide: true },
  );
  let log = "";
  let address = "";
  let shown = false;
  child.stderr.setEncoding("utf8");
  child.stderr.on("data", (text: string) => {
    log = (log + text).slice(-8000);
    address ||=
      log.match(
        /https:\/\/[a-z0-9]+(?:-[a-z0-9]+)+\.trycloudflare\.com/,
      )?.[0] ?? "";
    if (shown || !address || !log.includes("Registered tunnel connection"))
      return;
    shown = true;
    void waitForDns(new URL(address).hostname)
      .then(() => QRCode.toString(address, { type: "terminal", small: true }))
      .then((qr) =>
        console.log(
          `\n${qr}\nОткройте на телефоне (наведите камеру на код):\n  ${address}\n\nСейчас сайт виден из интернета всем, у кого есть этот адрес. Закрыть: Ctrl+C.\nЕсли страница не открылась, подождите минуту или включите мобильный интернет.`,
        ),
      );
  });
  const close = () => {
    child.kill();
    process.exit(0);
  };
  process.on("SIGINT", close);
  process.on("SIGTERM", close);
  process.on("exit", () => child.kill());
  child.on("error", () => {
    console.error("Не нашёл программу cloudflared. Установите её и повторите.");
    process.exit(1);
  });
  child.on("exit", (code) => {
    console.error(`Туннель закрылся (код ${code}).\n${log.slice(-1500)}`);
    process.exit(1);
  });
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
