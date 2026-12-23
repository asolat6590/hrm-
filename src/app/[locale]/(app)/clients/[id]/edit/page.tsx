import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { requireAdmin } from "@/lib/session";
import { ClientForm } from "../../client-form";
import { getClient } from "../../data";

export default async function EditClientPage({
  params,
}: PageProps<"/[locale]/clients/[id]/edit">) {
  const { locale, id } = await params;
  setRequestLocale(locale);
  await requireAdmin(locale);
  const t = await getTranslations("clients");
  const client = await getClient(id);
  if (!client) notFound();
  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-bold tracking-tight">{t("editTitle")}</h1>
      <ClientForm initial={{ ...client, note: client.note ?? "" }} />
    </div>
  );
}
