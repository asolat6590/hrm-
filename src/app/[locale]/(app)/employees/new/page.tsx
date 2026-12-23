import { getTranslations, setRequestLocale } from "next-intl/server";
import { requireAdmin } from "@/lib/session";
import { listWorkplaces } from "../data";
import { EmployeeForm } from "../employee-form";

export default async function NewEmployeePage({
  params,
}: PageProps<"/[locale]/employees/new">) {
  const { locale } = await params;
  setRequestLocale(locale);
  await requireAdmin(locale);
  const t = await getTranslations("employees");
  const workplaces = await listWorkplaces();

  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-bold tracking-tight">{t("newTitle")}</h1>
      <EmployeeForm
        initial={{ fullName: "", position: "", username: "", workplaceId: "" }}
        workplaces={workplaces}
      />
    </div>
  );
}
