"use server";

import { and, eq, ne } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { getLocale } from "next-intl/server";
import { z } from "zod";
import { db, schema } from "@/db";
import { redirect } from "@/i18n/navigation";
import { AccountError, createAccount, updateAccount } from "@/lib/accounts";
import { getCurrent } from "@/lib/session";

export type FieldName =
  "fullName" | "position" | "username" | "password" | "workplaceId";
export type ErrorCode =
  | "required"
  | "username_taken"
  | "bad_username"
  | "weak_password"
  | "workplace_taken"
  | "forbidden"
  | "not_found"
  | "unknown";

export type FormState = {
  errors?: Partial<Record<FieldName, ErrorCode>>;
  formError?: ErrorCode;
  values?: Record<string, string>;
};

const required = z.string().trim().min(1, "required").max(120);

const schemaFor = (isNew: boolean) =>
  z.object({
    id: z.string().optional(),
    fullName: required,
    position: required,
    username: required,
    password: isNew
      ? z.string().min(1, "required")
      : z
          .string()
          .optional()
          .transform((v) => v || undefined),
    workplaceId: z
      .string()
      .optional()
      .transform((v) => v || null),
  });

export async function saveEmployee(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const values = Object.fromEntries(
    [...formData.entries()].filter(
      ([k]) => !k.startsWith("$") && k !== "password",
    ),
  ) as Record<string, string>;

  // Every action checks the role itself: hiding buttons in the UI is not protection.
  const current = await getCurrent();
  if (current?.employee.role !== "admin")
    return { formError: "forbidden", values };

  const id = (formData.get("id") as string) || undefined;
  const parsed = schemaFor(!id).safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    const errors: FormState["errors"] = {};
    for (const issue of parsed.error.issues) {
      errors[issue.path[0] as FieldName] = "required";
    }
    return { errors, values };
  }
  const data = parsed.data;

  try {
    if (data.workplaceId) {
      const place = await db.query.workplaces.findFirst({
        where: eq(schema.workplaces.id, data.workplaceId),
      });
      if (!place) return { errors: { workplaceId: "not_found" }, values };
      if (place.employeeId && place.employeeId !== id) {
        return { errors: { workplaceId: "workplace_taken" }, values };
      }
    }

    let employeeId: string;
    if (id) {
      const existing = await db.query.employees.findFirst({
        where: eq(schema.employees.id, id),
      });
      if (!existing) return { formError: "not_found", values };
      await updateAccount(existing.userId, {
        username: data.username,
        name: data.fullName,
        password: data.password,
      });
      await db
        .update(schema.employees)
        .set({ fullName: data.fullName, position: data.position })
        .where(eq(schema.employees.id, id));
      employeeId = id;
    } else {
      const user = await createAccount({
        username: data.username,
        name: data.fullName,
        password: data.password as string,
      });
      const [created] = await db
        .insert(schema.employees)
        .values({
          userId: user.id,
          fullName: data.fullName,
          position: data.position,
          role: "employee",
        })
        .returning({ id: schema.employees.id });
      employeeId = created.id;
    }

    // One person — one desk: free the old desk, then take the new one.
    await db
      .update(schema.workplaces)
      .set({ employeeId: null })
      .where(
        data.workplaceId
          ? and(
              eq(schema.workplaces.employeeId, employeeId),
              ne(schema.workplaces.id, data.workplaceId),
            )
          : eq(schema.workplaces.employeeId, employeeId),
      );
    if (data.workplaceId) {
      await db
        .update(schema.workplaces)
        .set({ employeeId })
        .where(eq(schema.workplaces.id, data.workplaceId));
    }
  } catch (err) {
    if (err instanceof AccountError) {
      const field: FieldName =
        err.code === "weak_password" ? "password" : "username";
      return { errors: { [field]: err.code }, values };
    }
    console.error("saveEmployee failed", err);
    return { formError: "unknown", values };
  }

  revalidatePath("/[locale]", "layout");
  redirect({ href: "/employees", locale: await getLocale() });
  return {};
}
