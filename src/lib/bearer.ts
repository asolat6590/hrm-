import { timingSafeEqual } from "node:crypto";

/**
 * Checks `Authorization: Bearer <secret>` against a secret from .env.local.
 * A missing or too short secret lets nobody in.
 */
export function bearerMatches(
  header: string | null | undefined,
  secret: string | undefined,
): boolean {
  const expected = secret ?? "";
  const value = header ?? "";
  if (expected.length < 16 || !value.startsWith("Bearer ")) return false;
  const given = Buffer.from(value.slice(7));
  const want = Buffer.from(expected);
  return given.length === want.length && timingSafeEqual(given, want);
}
