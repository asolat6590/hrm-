import { AlarmClock, CheckCircle2, Clock, UserX } from "lucide-react";
import { getFormatter, getTranslations } from "next-intl/server";
import { Avatar } from "@/components/avatar";
import { FadeIn } from "@/components/motion";
import type { Employee } from "@/db/schema";
import { addMinutesHHMM, isPastDeadline, isWorkingDay } from "@/lib/attendance";
import {
  getSettings,
  getTodayWorkDay,
  listTodayAttendance,
} from "@/lib/attendance-server";
import { todayISO } from "@/lib/dates";
import { FinishWorkButton } from "./finish-work-button";

const HM = { hour: "2-digit", minute: "2-digit" } as const;

/** Employee's own day: check-in time, lateness, "Закончить работу". */
export async function MyDayCard({ employee }: { employee: Employee }) {
  const t = await getTranslations("attendance");
  const format = await getFormatter();
  const day = await getTodayWorkDay(employee.id);
  if (!day) return null;

  return (
    <FadeIn
      delay={0.05}
      className="glass flex flex-wrap items-center gap-x-8 gap-y-4 rounded-3xl p-5"
      data-testid="my-day"
    >
      <div>
        <p className="text-xs font-semibold uppercase tracking-wider text-muted">
          {t("checkedInAt")}
        </p>
        <p className="mt-1 text-3xl font-bold tabular-nums">
          {format.dateTime(day.firstCheckIn, HM)}
        </p>
      </div>
      <div>
        {day.isLate ? (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/15 px-3 py-1 text-sm font-semibold text-amber-700 dark:text-amber-300">
            <AlarmClock className="size-4" />
            {t("lateBy", { minutes: day.lateMinutes })}
          </span>
        ) : (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 px-3 py-1 text-sm font-semibold text-emerald-700 dark:text-emerald-300">
            <CheckCircle2 className="size-4" />
            {t("onTime")}
          </span>
        )}
      </div>
      <div className="ml-auto">
        <FinishWorkButton />
      </div>
    </FadeIn>
  );
}

/** Admin: who has not checked in after the deadline, who was late today. */
export async function TodayAttendanceCard() {
  const t = await getTranslations("attendance");
  const format = await getFormatter();
  const [settings, rows] = await Promise.all([
    getSettings(),
    listTodayAttendance(),
  ]);
  const now = new Date();
  const deadline = addMinutesHHMM(
    settings.workdayStart,
    settings.lateGraceMinutes,
  );
  const workingDay = isWorkingDay(todayISO(now), settings);
  const past = isPastDeadline(now, settings);

  const missing = rows.filter((r) => !r.firstCheckIn);
  const late = rows.filter((r) => r.isLate);
  const came = rows.length - missing.length;

  return (
    <FadeIn
      delay={0.1}
      as="section"
      className="glass space-y-5 rounded-3xl p-5 sm:p-6"
      data-testid="today-attendance"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-lg font-bold">{t("todayTitle")}</h2>
        <p className="text-sm text-muted">
          {t("cameCount", { came, total: rows.length })}
        </p>
      </div>

      <div>
        <h3 className="mb-2 flex items-center gap-2 text-sm font-semibold text-rose-600 dark:text-rose-400">
          <UserX className="size-4" />
          {t("notCheckedIn", { deadline })}
        </h3>
        {!workingDay ? (
          <p className="text-sm text-muted">{t("dayOff")}</p>
        ) : !past ? (
          <p className="flex items-center gap-2 text-sm text-muted">
            <Clock className="size-4" />
            {t("beforeDeadline", { deadline })}
          </p>
        ) : missing.length === 0 ? (
          <p className="text-sm text-emerald-600">{t("everyoneIn")}</p>
        ) : (
          <ul
            className="grid gap-2 sm:grid-cols-2"
            data-testid="not-checked-in"
          >
            {missing.map((r) => (
              <li
                key={r.id}
                className="flex items-center gap-3 rounded-2xl bg-rose-500/10 px-3 py-2"
              >
                <Avatar name={r.fullName} />
                <div className="min-w-0">
                  <p className="truncate font-semibold">{r.fullName}</p>
                  <p className="truncate text-xs text-muted">{r.position}</p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      {late.length > 0 && (
        <div>
          <h3 className="mb-2 flex items-center gap-2 text-sm font-semibold text-amber-700 dark:text-amber-300">
            <AlarmClock className="size-4" />
            {t("lateToday")}
          </h3>
          <ul className="space-y-1.5 text-sm" data-testid="late-today">
            {late.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center gap-x-3">
                <span className="font-medium">{r.fullName}</span>
                <span className="tabular-nums text-muted">
                  {r.firstCheckIn && format.dateTime(r.firstCheckIn, HM)}
                </span>
                <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-xs font-semibold text-amber-700 dark:text-amber-300">
                  {t("lateBy", { minutes: r.lateMinutes })}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </FadeIn>
  );
}
