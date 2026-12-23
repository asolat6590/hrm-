import { describe, expect, it } from "vitest";
import ru from "../messages/ru.json";
import uz from "../messages/uz.json";

function keys(obj: Record<string, unknown>, prefix = ""): string[] {
  return Object.entries(obj).flatMap(([k, v]) =>
    v && typeof v === "object"
      ? keys(v as Record<string, unknown>, `${prefix}${k}.`)
      : [`${prefix}${k}`],
  );
}

describe("translations", () => {
  it("ru and uz have the same keys", () => {
    expect(keys(uz).sort()).toEqual(keys(ru).sort());
  });
  it("no empty strings", () => {
    for (const [name, m] of [
      ["ru", ru],
      ["uz", uz],
    ] as const) {
      const empty = keys(m).filter((k) => {
        const v = k
          .split(".")
          .reduce<unknown>((o, p) => (o as Record<string, unknown>)[p], m);
        return typeof v === "string" && v.trim() === "";
      });
      expect(empty, name).toEqual([]);
    }
  });
});
