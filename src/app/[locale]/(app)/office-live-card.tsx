import { ArrowRight } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { FadeIn } from "@/components/motion";
import { Link } from "@/i18n/navigation";
import { getPlan, listZones } from "@/lib/office-data";
import { listPeopleInOffice } from "@/lib/office-live";
import { LiveDots } from "./office/live-dots";
import { MiniPlan } from "./office/mini-plan";

/** Admin home: small office plan with everyone who is in the office now. */
export async function OfficeLiveCard() {
  const t = await getTranslations("officeLive");
  const [plan, zones, people] = await Promise.all([
    getPlan(),
    listZones(),
    listPeopleInOffice(),
  ]);
  return (
    <FadeIn
      as="section"
      delay={0.1}
      className="glass relative z-10 rounded-3xl p-5 sm:p-6"
    >
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-bold">{t("title")}</h2>
        <Link
          href="/office"
          className="inline-flex items-center gap-1 text-sm font-semibold text-brand-600 hover:underline dark:text-brand-100"
        >
          {t("openPlan")} <ArrowRight className="size-4" />
        </Link>
      </div>
      <LiveDots initial={people}>
        <MiniPlan
          plan={{
            imageUrl: plan.imageFile
              ? `/api/office-plan/image?v=${plan.version}`
              : null,
            width: plan.width,
            height: plan.height,
          }}
          zones={zones}
          // Empty seats would look like people here.
          seats={[]}
        />
      </LiveDots>
    </FadeIn>
  );
}
