import { getTranslations, setRequestLocale } from "next-intl/server";
import { FadeIn } from "@/components/motion";
import { SimulatorToggle } from "@/components/simulator-toggle";
import { getSettings } from "@/lib/attendance-server";
import { requireAdmin } from "@/lib/session";
import { isSimulatorRunning } from "@/lib/simulator-control";
import { LiveMap } from "./live-map";

export default async function MapPage({ params }: PageProps<"/[locale]/map">) {
  const { locale } = await params;
  setRequestLocale(locale);
  await requireAdmin(locale);
  const t = await getTranslations("map");
  const s = await getSettings();

  return (
    <div className="space-y-6">
      <FadeIn className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">{t("title")}</h1>
          <p className="mt-1 text-muted">{t("subtitle")}</p>
        </div>
        <SimulatorToggle initial={isSimulatorRunning()} />
      </FadeIn>
      <LiveMap
        office={{ name: s.officeName, lat: s.officeLat, lng: s.officeLng }}
      />
    </div>
  );
}
