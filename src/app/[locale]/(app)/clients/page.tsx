import { Plus } from "lucide-react";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { FadeIn } from "@/components/motion";
import { Link } from "@/i18n/navigation";
import { requireAdmin } from "@/lib/session";
import { ClientList } from "./client-list";
import { listClients } from "./data";

export default async function ClientsPage({
  params,
}: PageProps<"/[locale]/clients">) {
  const { locale } = await params;
  setRequestLocale(locale);
  await requireAdmin(locale);
  const t = await getTranslations("clients");
  const rows = await listClients();

  return (
    <div className="space-y-6">
      <FadeIn className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">{t("title")}</h1>
          <p className="mt-1 text-muted">
            {t("subtitle", { count: rows.length })}
          </p>
        </div>
        <Link href="/clients/new" className="btn-primary">
          <Plus className="size-4" /> {t("add")}
        </Link>
      </FadeIn>
      <ClientList rows={rows} />
    </div>
  );
}
