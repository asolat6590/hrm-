import { UserPlus } from "lucide-react";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { FadeIn } from "@/components/motion";
import { Link } from "@/i18n/navigation";
import { requireUser } from "@/lib/session";
import { listEmployees } from "./data";
import { EmployeeList } from "./employee-list";

export default async function EmployeesPage({
  params,
}: PageProps<"/[locale]/employees">) {
  const { locale } = await params;
  setRequestLocale(locale);
  const { employee } = await requireUser(locale);
  const t = await getTranslations("employees");
  const rows = await listEmployees();
  const isAdmin = employee.role === "admin";

  return (
    <div className="space-y-6">
      <FadeIn className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">{t("title")}</h1>
          <p className="mt-1 text-muted">
            {t("subtitle", { count: rows.length })}
          </p>
        </div>
        {isAdmin && (
          <Link
            href="/employees/new"
            className="inline-flex items-center gap-2 rounded-2xl bg-gradient-to-r from-brand-500 to-brand-700 px-4 py-2.5 font-semibold text-white shadow-lg shadow-brand-600/25 transition hover:-translate-y-0.5 hover:shadow-xl"
          >
            <UserPlus className="size-4" /> {t("add")}
          </Link>
        )}
      </FadeIn>
      <EmployeeList rows={rows} isAdmin={isAdmin} />
    </div>
  );
}
