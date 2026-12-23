import "server-only";
import { eq } from "drizzle-orm";
import { headers } from "next/headers";
import { cache } from "react";
import { db, schema } from "@/db";
import { redirect } from "@/i18n/navigation";
import { auth } from "@/lib/auth";

/** The signed-in user + their employee record, or null. Cached per request. */
export const getCurrent = cache(async () => {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return null;

  const employee = await db.query.employees.findFirst({
    where: eq(schema.employees.userId, session.user.id),
  });
  if (!employee?.isActive) return null;

  return { user: session.user, employee };
});

export type Current = NonNullable<Awaited<ReturnType<typeof getCurrent>>>;

export async function requireUser(locale: string): Promise<Current> {
  const current = await getCurrent();
  if (!current) return redirect({ href: "/login", locale });
  return current;
}

/** Only admins pass; employees are sent back to the home page. */
export async function requireAdmin(locale: string): Promise<Current> {
  const current = await requireUser(locale);
  if (current.employee.role !== "admin") return redirect({ href: "/", locale });
  return current;
}
