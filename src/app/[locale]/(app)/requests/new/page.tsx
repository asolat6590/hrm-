import { getTranslations, setRequestLocale } from "next-intl/server";
import { todayISO } from "@/lib/dates";
import { requireAdmin } from "@/lib/session";
import { listAssignees, listClientOptions } from "../data";
import { RequestForm } from "../request-form";

export default async function NewRequestPage({
  params,
  searchParams,
}: PageProps<"/[locale]/requests/new">) {
  const { locale } = await params;
  setRequestLocale(locale);
  await requireAdmin(locale);
  const t = await getTranslations("requests");
  const { client } = await searchParams;
  const [clients, employees] = await Promise.all([
    listClientOptions(),
    listAssignees(),
  ]);
  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-bold tracking-tight">{t("newTitle")}</h1>
      <RequestForm
        clients={clients}
        employees={employees}
        minDate={todayISO()}
        preselectClient={typeof client === "string" ? client : undefined}
      />
    </div>
  );
}
