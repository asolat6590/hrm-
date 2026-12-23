import { eq } from "drizzle-orm";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { db, schema } from "@/db";
import { requireAdmin } from "@/lib/session";
import { listWorkplaces } from "../../data";
import { EmployeeForm } from "../../employee-form";

export default async function EditEmployeePage({
  params,
}: PageProps<"/[locale]/employees/[id]/edit">) {
  const { locale, id } = await params;
  setRequestLocale(locale);
  await requireAdmin(locale);
  const t = await getTranslations("employees");

  const [row] = await db
    .select({ employee: schema.employees, username: schema.user.username })
    .from(schema.employees)
    .innerJoin(schema.user, eq(schema.user.id, schema.employees.userId))
    .where(eq(schema.employees.id, id));
  if (!row) notFound();

  const workplaces = await listWorkplaces();
  const current = workplaces.find((w) => w.employeeId === id);

  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-bold tracking-tight">{t("editTitle")}</h1>
      <EmployeeForm
        initial={{
          id,
          fullName: row.employee.fullName,
          position: row.employee.position,
          username: row.username ?? "",
          workplaceId: current?.id ?? "",
        }}
        workplaces={workplaces}
      />
    </div>
  );
}
