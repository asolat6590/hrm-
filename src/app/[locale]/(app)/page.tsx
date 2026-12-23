import { eq } from "drizzle-orm";
import { ArrowRight, MapPin, ShieldCheck } from "lucide-react";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Avatar } from "@/components/avatar";
import { FadeIn } from "@/components/motion";
import { db, schema } from "@/db";
import { STATUSES } from "@/db/schema";
import { Link } from "@/i18n/navigation";
import { requireUser } from "@/lib/session";
import { MyDayCard, TodayAttendanceCard } from "./attendance-cards";
import { OfficeLiveCard } from "./office-live-card";

const STATUS_STYLE = {
  in_office: "from-status-in/25 to-status-in/5 text-status-in",
  out_of_office: "from-status-out/25 to-status-out/5 text-status-out",
  off_work: "from-status-off/25 to-status-off/5 text-status-off",
} as const;

export default async function HomePage({ params }: PageProps<"/[locale]">) {
  const { locale } = await params;
  setRequestLocale(locale);
  const { employee } = await requireUser(locale);
  const t = await getTranslations("home");
  const tc = await getTranslations("common");
  const to = await getTranslations("office");

  const [team, myPlace] = await Promise.all([
    db
      .select({ status: schema.employees.status })
      .from(schema.employees)
      .where(eq(schema.employees.isActive, true)),
    db.query.workplaces.findFirst({
      where: eq(schema.workplaces.employeeId, employee.id),
    }),
  ]);
  const counts = Object.fromEntries(
    STATUSES.map((s) => [s, team.filter((e) => e.status === s).length]),
  ) as Record<(typeof STATUSES)[number], number>;

  return (
    <div className="space-y-8">
      <FadeIn className="glass relative overflow-hidden rounded-3xl p-6 sm:p-8">
        <div className="absolute -right-16 -top-16 size-56 rounded-full bg-brand-500/15 blur-2xl" />
        <div className="relative flex flex-wrap items-center gap-5">
          <Avatar name={employee.fullName} size="lg" />
          <div className="min-w-0 flex-1">
            <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
              {t("greeting", { name: employee.fullName.split(" ")[0] })}
            </h1>
            <p className="mt-1 text-muted">
              {t("youAre")}:{" "}
              <span
                className="inline-flex items-center gap-1 font-semibold text-[var(--fg)]"
                data-testid="home-role"
              >
                {employee.role === "admin" && (
                  <ShieldCheck className="size-4 text-brand-600" />
                )}
                {tc(`roles.${employee.role}`)}
              </span>{" "}
              · {employee.position}
            </p>
            <p className="mt-1 flex items-center gap-1 text-sm text-muted">
              <MapPin className="size-4" /> {t("workplace")}:{" "}
              <span className="font-medium text-[var(--fg)]">
                {myPlace
                  ? `${to("seat", { code: myPlace.code })}${myPlace.pcCode ? ` · ${myPlace.pcCode}` : ""}`
                  : t("noWorkplace")}
              </span>
            </p>
          </div>
        </div>
        {employee.role === "admin" && (
          <p className="relative mt-5 rounded-2xl bg-brand-500/10 px-4 py-3 text-sm text-brand-700 dark:text-brand-100">
            {t("adminHint")}
          </p>
        )}
      </FadeIn>

      {employee.role === "admin" ? (
        <>
          <TodayAttendanceCard />
          <OfficeLiveCard />
        </>
      ) : (
        <MyDayCard employee={employee} />
      )}

      <section>
        <h2 className="mb-3 text-sm font-semibold uppercase tracking-wider text-muted">
          {t("team")}
        </h2>
        <div className="grid gap-4 sm:grid-cols-3">
          {STATUSES.slice()
            .reverse()
            .map((s, i) => (
              <FadeIn
                key={s}
                delay={0.08 * (i + 1)}
                className={`glass rounded-3xl bg-gradient-to-br p-5 ${STATUS_STYLE[s]}`}
              >
                <p className="text-sm font-medium text-[var(--fg)]">
                  {tc(`statuses.${s}`)}
                </p>
                <p className="mt-2 text-4xl font-bold tabular-nums">
                  {counts[s]}
                </p>
                <p className="text-xs text-muted">
                  {t("people", { count: counts[s] })}
                </p>
              </FadeIn>
            ))}
        </div>
      </section>

      <FadeIn delay={0.35}>
        <Link
          href="/employees"
          className="group inline-flex items-center gap-2 rounded-2xl bg-gradient-to-r from-brand-500 to-brand-700 px-5 py-3 font-semibold text-white shadow-lg shadow-brand-600/25 transition hover:shadow-xl"
        >
          {t("openEmployees")}
          <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" />
        </Link>
      </FadeIn>
    </div>
  );
}
