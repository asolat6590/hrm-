import type { IncomingMessage } from "node:http";
import { describe, expect, it } from "vitest";
import { isDevTool, siteHeaders } from "../scripts/phone-proxy";

const site = new URL("http://localhost:3000");
const req = (headers: Record<string, string>) =>
  ({ headers: { host: "10.0.0.5:3443", ...headers } }) as IncomingMessage;

describe("phone proxy headers", () => {
  it("translates its own address to the site's", () => {
    const h = siteHeaders(
      req({
        origin: "https://10.0.0.5:3443",
        referer: "https://10.0.0.5:3443/ru",
        "x-forwarded-host": "evil.test",
      }),
      site,
    );
    expect(h).toEqual({
      host: "localhost:3000",
      origin: "http://localhost:3000",
      referer: "http://localhost:3000/ru",
    });
  });
  it("keeps a foreign origin, so the site can refuse it", () => {
    expect(siteHeaders(req({ origin: "https://evil.test" }), site).origin).toBe(
      "https://evil.test",
    );
  });
  it("takes the visitor's address only from Cloudflare", () => {
    expect(
      siteHeaders(req({ "x-forwarded-for": "1.1.1.1" }), site),
    ).not.toHaveProperty("x-forwarded-for");
    expect(
      siteHeaders(
        req({ "x-forwarded-for": "1.1.1.1", "cf-connecting-ip": "2.2.2.2" }),
        site,
      )["x-forwarded-for"],
    ).toBe("2.2.2.2");
  });
  it("recognises developer tools, not pages and assets", () => {
    expect(isDevTool("/__nextjs_original-stack-frames")).toBe(true);
    expect(isDevTool("//__nextjs_launch-editor?file=x")).toBe(true);
    expect(isDevTool("/_next/static/chunks/a.js")).toBe(false);
    expect(isDevTool("/ru/map")).toBe(false);
  });
});
