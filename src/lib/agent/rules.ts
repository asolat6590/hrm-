/**
 * Pure rules for the agent API (tested in tests/agent-rules.test.ts).
 */

const CYR_TO_LAT: Record<string, string> = {
  а: "a",
  б: "b",
  в: "v",
  г: "g",
  д: "d",
  е: "e",
  ё: "e",
  ж: "j",
  з: "z",
  и: "i",
  й: "y",
  к: "k",
  л: "l",
  м: "m",
  н: "n",
  о: "o",
  п: "p",
  р: "r",
  с: "s",
  т: "t",
  у: "u",
  ф: "f",
  х: "x",
  ц: "ts",
  ч: "ch",
  ш: "sh",
  щ: "sh",
  ъ: "",
  ы: "i",
  ь: "",
  э: "e",
  ю: "yu",
  я: "ya",
  ў: "o",
  қ: "q",
  ғ: "g",
  ҳ: "h",
};

/**
 * Lower case, Cyrillic → Latin, Uzbek spellings unified, so "Азиз",
 * "aziz" and "AZIZ" are the same and "Sherzod" finds "Шерзод".
 */
export function normalizeName(s: string): string {
  return s
    .toLowerCase()
    .replace(/[Ѐ-ӿ]/g, (ch) => CYR_TO_LAT[ch] ?? ch)
    .replace(/[ʻʼ'`‘’]/g, "")
    .replace(/kh/g, "x")
    .replace(/h/g, "x")
    .replace(/[^a-z0-9 ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * How well `query` matches a full name: 0 — no match, higher is better.
 * Every word of the query must be the start of some word of the name
 * (so "Аз" or "Рахимов Азиз" both find "Азиз Рахимов").
 */
export function nameScore(fullName: string, query: string): number {
  const words = normalizeName(fullName).split(" ");
  const parts = normalizeName(query).split(" ").filter(Boolean);
  if (parts.length === 0) return 0;
  let score = 0;
  for (const p of parts) {
    if (words.includes(p)) score += 3;
    else if (words.some((w) => w.startsWith(p))) score += 1;
    else return 0;
  }
  return score;
}

/** People whose names match, best first. */
export function matchByName<T extends { fullName: string }>(
  people: T[],
  query: string,
): T[] {
  return people
    .map((p) => ({ p, s: nameScore(p.fullName, query) }))
    .filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s || a.p.fullName.localeCompare(b.p.fullName))
    .map((x) => x.p);
}

/**
 * The single best match, or why there is none. Several people with the same
 * best score → ambiguous (the agent should ask which one).
 */
export function resolveName<T extends { fullName: string }>(
  people: T[],
  query: string,
):
  | { ok: true; person: T }
  | { ok: false; error: "not_found" }
  | { ok: false; error: "ambiguous"; matches: T[] } {
  const scored = people
    .map((p) => ({ p, s: nameScore(p.fullName, query) }))
    .filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s);
  if (scored.length === 0) return { ok: false, error: "not_found" };
  const best = scored.filter((x) => x.s === scored[0].s).map((x) => x.p);
  if (best.length > 1) return { ok: false, error: "ambiguous", matches: best };
  return { ok: true, person: best[0] };
}

export type Candidate = {
  id: string;
  fullName: string;
  status: "off_work" | "out_of_office" | "in_office";
  /** Requests this person is working on right now (status in_progress). */
  inProgress: number;
  /** Requests assigned but not started yet. */
  assigned: number;
};

export type FreeCheck =
  { ok: true } | { ok: false; error: "not_in_office" | "busy" };

/** "Free in the office": in the office and not working on a request now. */
export function checkFree(c: Candidate): FreeCheck {
  if (c.status !== "in_office") return { ok: false, error: "not_in_office" };
  if (c.inProgress > 0) return { ok: false, error: "busy" };
  return { ok: true };
}

/** Free person with the fewest waiting requests; ties — by name. */
export function pickFree(candidates: Candidate[]): Candidate | null {
  const free = candidates.filter((c) => checkFree(c).ok);
  free.sort(
    (a, b) => a.assigned - b.assigned || a.fullName.localeCompare(b.fullName),
  );
  return free[0] ?? null;
}

/** Office zone that contains a point on the plan (fractions 0..1). */
export function zoneAt<
  Z extends { x: number; y: number; w: number; h: number },
>(zones: Z[], x: number, y: number): Z | null {
  const inside = zones.filter(
    (z) => x >= z.x && x <= z.x + z.w && y >= z.y && y <= z.y + z.h,
  );
  // Nested zones: the smallest one is the most specific.
  inside.sort((a, b) => a.w * a.h - b.w * b.h);
  return inside[0] ?? null;
}
