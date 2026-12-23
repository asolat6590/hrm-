import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createHttpServer } from "../mcp-server/server";

const KEY = "test-key-for-vitest-only-1234567890";
const server = createHttpServer({
  key: KEY,
  siteUrl: "http://127.0.0.1:9", // nothing listens there
  perMinute: 1000,
});
let url = "";

beforeAll(async () => {
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/mcp`;
});
afterAll(() => new Promise<void>((r) => server.close(() => r())));

const rpc = (body: object, key?: string) =>
  fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json, text/event-stream",
      ...(key ? { Authorization: `Bearer ${key}` } : {}),
    },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, ...body }),
  });

describe("MCP server", () => {
  it("lets nobody in without the key", async () => {
    const res = await rpc({ method: "tools/list" });
    expect(res.status).toBe(401);
    const body = await res.json();
    expect(body.error.message).toMatch(/Нужен ключ/);
  });

  it("rejects a wrong key", async () => {
    const res = await rpc(
      { method: "tools/list" },
      "wrong-key-wrong-key-wrong",
    );
    expect(res.status).toBe(401);
    expect((await res.json()).error.message).toMatch(/Неверный ключ/);
  });

  it("with the key — lists the five tools", async () => {
    const res = await rpc({ method: "tools/list" }, KEY);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(
      body.result.tools.map((t: { name: string }) => t.name).sort(),
    ).toEqual([
      "assign_request",
      "attendance_summary",
      "employees_now",
      "find_employee",
      "late_today",
    ]);
  });

  it("site down → a clear message, not a crash", async () => {
    const res = await rpc(
      {
        method: "tools/call",
        params: { name: "employees_now", arguments: {} },
      },
      KEY,
    );
    const body = await res.json();
    expect(body.result.isError).toBe(true);
    expect(body.result.content[0].text).toMatch(/не отвечает.*pnpm dev/);
  });

  it("refuses to start with a short key", () => {
    expect(() => createHttpServer({ key: "short", siteUrl: "x" })).toThrow();
  });
});
