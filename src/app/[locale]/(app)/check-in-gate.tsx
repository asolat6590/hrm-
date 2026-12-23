import { Clock, LocateFixed, MapPin, Monitor } from "lucide-react";
import { getFormatter, getTranslations } from "next-intl/server";
import { Avatar } from "@/components/avatar";
import { FadeIn } from "@/components/motion";
import type { Employee } from "@/db/schema";
import { addMinutesHHMM } from "@/lib/attendance";
import { getSettings, getTodayWorkDay } from "@/lib/attendance-server";
import { getPlan, listSeats, listZones } from "@/lib/office-data";
import { CheckInButton } from "./check-in-button";
import { MiniPlan } from "./office/mini-plan";

/**
 * Shown instead of every page until the employee presses "Я пришёл".
 * Shows the employee's own seat so they know where to go.
 */
export async function CheckInGate({ employee }: { employee: Employee }) {
  const t = await getTranslations("attendance");
  const to = await getTranslations("office");
  const format = await getFormatter();
  const [settings, today, plan, seats, zones] = await Promise.all([
    getSettings(),
    getTodayWorkDay(employee.id),
    getPlan(),
    listSeats(),
    listZones(),
  ]);
  const mySeat = seats.find((s) => s.employeeId === employee.id);
  const deadline = addMinutesHHMM(
    settings.workdayStart,
    settings.lateGraceMinutes,
  );
  const rules = {
    workdayStart: settings.workdayStart,
    lateGraceMinutes: settings.lateGraceMinutes,
    workingDays: settings.workingDays,
  };

  return (
    <div
      className="grid gap-6 lg:grid-cols-[1fr_1.1fr]"
      data-testid="check-in-gate"
    >
      <FadeIn className="glass relative overflow-hidden rounded-3xl p-6 sm:p-8">
        <div className="absolute -left-20 -top-20 size-64 rounded-full bg-status-in/15 blur-3xl" />
        <div className="relative space-y-6">
          <div className="flex items-center gap-4">
            <Avatar name={employee.fullName} size="lg" />
            <div>
              <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
                {t("gateTitle", { name: employee.fullName.split(" ")[0] })}
              </h1>
              <p className="text-muted">{t("gateText")}</p>
            </div>
          </div>

          {today?.lastCheckOut && (
            <p className="rounded-2xl bg-slate-500/10 px-4 py-3 text-sm">
              {t("finishedToday", {
                time: format.dateTime(today.lastCheckOut, {
                  hour: "2-digit",
                  minute: "2-digit",
                }),
              })}
            </p>
          )}

          {employee.phoneTracking && (
            <p
              className="flex items-start gap-2 rounded-2xl bg-blue-500/10 px-4 py-3 text-sm text-blue-800 dark:text-blue-200"
              data-testid="tracking-notice"
            >
              <LocateFixed className="mt-0.5 size-4 shrink-0" />
              {t("trackingNotice")}
            </p>
          )}

          <CheckInButton rules={rules} cameToday={Boolean(today)} />

          <p className="flex items-center gap-2 text-sm text-muted">
            <Clock className="size-4 shrink-0" />
            {t("rules", { start: settings.workdayStart, deadline })}
          </p>
        </div>
      </FadeIn>

      <FadeIn delay={0.12} className="glass space-y-4 rounded-3xl p-6">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
          <h2 className="flex items-center gap-2 text-lg font-bold">
            <MapPin className="size-5 text-brand-600" />
            {mySeat ? to("seat", { code: mySeat.code }) : t("noSeat")}
          </h2>
          {mySeat?.pcCode && (
            <span className="flex items-center gap-1.5 text-sm text-muted">
              <Monitor className="size-4" /> {mySeat.pcCode}
            </span>
          )}
        </div>
        <MiniPlan
          plan={{
            imageUrl: plan.imageFile
              ? `/api/office-plan/image?v=${plan.version}`
              : null,
            width: plan.width,
            height: plan.height,
          }}
          zones={zones}
          seats={seats}
          highlightId={mySeat?.id}
        />
      </FadeIn>
    </div>
  );
}
