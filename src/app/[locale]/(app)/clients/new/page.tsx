import { getTranslations, setRequestLocale } from "next-intl/server";
import { requireAdmin } from "@/lib/session";
import { ClientForm } from "../client-form";

export default async function NewClientPage({
  params,
}: PageProps<"/[locale]/clients/new">) {
  const { locale } = await params;
  setRequestLocale(locale);
  await requireAdmin(locale);
  const t = await getTranslations("clients");
  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-bold tracking-tight">{t("newTitle")}</h1>
      <ClientForm
        initial={{
          name: "",
          phone: "",
          address: "",
          note: "",
          lat: null,
          lng: null,
        }}
      />
    </div>
  );
}
