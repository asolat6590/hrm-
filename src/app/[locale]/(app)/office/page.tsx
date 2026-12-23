import { getTranslations, setRequestLocale } from "next-intl/server";
import { FadeIn } from "@/components/motion";
import { SimulatorToggle } from "@/components/simulator-toggle";
import {
  getPlan,
  listActiveEmployees,
  listSeats,
  listZones,
} from "@/lib/office-data";
import { requireUser } from "@/lib/session";
import { isSimulatorRunning } from "@/lib/simulator-control";
import { OfficePlan } from "./office-plan";

export default async function OfficePage({
  params,
}: PageProps<"/[locale]/office">) {
  const { locale } = await params;
  setRequestLocale(locale);
  const { employee } = await requireUser(locale);
  const isAdmin = employee.role === "admin";
  const t = await getTranslations("office");

  const [plan, seats, zones, employees] = await Promise.all([
    getPlan(),
    listSeats(),
    listZones(),
    isAdmin ? listActiveEmployees() : Promise.resolve([]),
  ]);

  return (
    <div className="space-y-6">
      <FadeIn className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">{t("title")}</h1>
          <p className="mt-1 text-muted">{t("subtitle")}</p>
        </div>
        {isAdmin && <SimulatorToggle initial={isSimulatorRunning()} />}
      </FadeIn>
      <OfficePlan
        plan={{
          imageUrl: plan.imageFile
            ? `/api/office-plan/image?v=${plan.version}`
            : null,
          width: plan.width,
          height: plan.height,
        }}
        seats={seats}
        zones={zones}
        employees={employees}
        isAdmin={isAdmin}
      />
    </div>
  );
}
