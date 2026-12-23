/**
 * Login accounts are managed only by the admin (and by the seed script).
 * Passwords go through Better Auth's hasher (scrypt) — plain text is never stored.
 * Shared by Server Actions and src/db/seed.ts, so no "server-only" import here.
 */
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { auth } from "@/lib/auth";

export const USERNAME_RE = /^[a-z0-9._-]{3,32}$/;

export class AccountError extends Error {
  constructor(
    public code: "username_taken" | "weak_password" | "bad_username",
  ) {
    super(code);
  }
}

function normalize(username: string) {
  return username.trim().toLowerCase();
}

async function assertUsernameFree(username: string, exceptUserId?: string) {
  const [existing] = await db
    .select({ id: schema.user.id })
    .from(schema.user)
    .where(eq(schema.user.username, username));
  if (existing && existing.id !== exceptUserId) {
    throw new AccountError("username_taken");
  }
}

async function hashPassword(password: string) {
  const ctx = await auth.$context;
  if (password.length < ctx.password.config.minPasswordLength) {
    throw new AccountError("weak_password");
  }
  return ctx.password.hash(password);
}

export async function createAccount(input: {
  username: string;
  name: string;
  password: string;
}) {
  const username = normalize(input.username);
  if (!USERNAME_RE.test(username)) throw new AccountError("bad_username");
  await assertUsernameFree(username);

  const ctx = await auth.$context;
  const hash = await hashPassword(input.password);
  const created = await ctx.internalAdapter.createUser(
    {
      name: input.name,
      // Better Auth requires an email; staff log in by username, so use an internal address.
      email: `${username}@office-crm.local`,
      emailVerified: true,
      username,
      displayUsername: username,
    },
    { method: "admin" },
  );
  await ctx.internalAdapter.linkAccount({
    providerId: "credential",
    accountId: created.id,
    userId: created.id,
    password: hash,
  });
  return created;
}

export async function updateAccount(
  userId: string,
  input: { username: string; name: string; password?: string },
) {
  const username = normalize(input.username);
  if (!USERNAME_RE.test(username)) throw new AccountError("bad_username");
  await assertUsernameFree(username, userId);

  const ctx = await auth.$context;
  await ctx.internalAdapter.updateUser(userId, {
    name: input.name,
    username,
    displayUsername: username,
    email: `${username}@office-crm.local`,
  });
  if (input.password) {
    await ctx.internalAdapter.updatePassword(
      userId,
      await hashPassword(input.password),
    );
  }
}
