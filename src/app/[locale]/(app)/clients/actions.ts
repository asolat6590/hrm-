"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { getLocale } from "next-intl/server";
import { z } from "zod";
import { db, schema } from "@/db";
import { redirect } from "@/i18n/navigation";
import { getCurrent } from "@/lib/session";

export type ClientField = "name" | "phone" | "address" | "point" | "note";
export type ClientError =
  "required" | "bad_phone" | "no_point" | "forbidden" | "not_found" | "unknown";
export type ClientFormState = {
  errors?: Partial<Record<ClientField, ClientError>>;
  formError?: ClientError;
  values?: Record<string, string>;
};

const PHONE_RE = /^[+\d\s()-]{7,20}$/;

const ClientInput = z.object({
  id: z.string().optional(),
  name: z.string().trim().min(1, "required").max(120),
  phone: z.string().trim().min(1, "required").regex(PHONE_RE, "bad_phone"),
  address: z.string().trim().min(1, "required").max(200),
  lat: z.coerce.number().min(-90).max(90),
  lng: z.coerce.number().min(-180).max(180),
  note: z
    .string()
    .trim()
    .max(500)
    .optional()
    .transform((v) => v || null),
});

export async function saveClient(
  _prev: ClientFormState,
  formData: FormData,
): Promise<ClientFormState> {
  const raw = Object.fromEntries(formData) as Record<string, string>;
  const values = Object.fromEntries(
    Object.entries(raw).filter(([k]) => !k.startsWith("$")),
  );

  const current = await getCurrent();
  if (current?.employee.role !== "admin")
    return { formError: "forbidden", values };

  const parsed = ClientInput.safeParse({
    ...raw,
    lat: raw.lat || undefined,
    lng: raw.lng || undefined,
  });
  if (!parsed.success) {
    const errors: ClientFormState["errors"] = {};
    for (const issue of parsed.error.issues) {
      const key = String(issue.path[0]);
      if (key === "lat" || key === "lng") errors.point = "no_point";
      else
        errors[key as ClientField] =
          issue.message === "bad_phone" ? "bad_phone" : "required";
    }
    return { errors, values };
  }
  const { id, ...data } = parsed.data;

  try {
    if (id) {
      const res = await db
        .update(schema.clients)
        .set(data)
        .where(eq(schema.clients.id, id))
        .returning({ id: schema.clients.id });
      if (res.length === 0) return { formError: "not_found", values };
    } else {
      await db.insert(schema.clients).values(data);
    }
  } catch (err) {
    console.error("saveClient failed", err);
    return { formError: "unknown", values };
  }

  revalidatePath("/[locale]", "layout");
  redirect({ href: "/clients", locale: await getLocale() });
  return {};
}
