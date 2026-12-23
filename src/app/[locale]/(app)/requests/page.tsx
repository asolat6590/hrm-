import { CalendarClock, Plus, UserRound } from "lucide-react";
import {
  getFormatter,
  getTranslations,
  setRequestLocale,
} from "next-intl/server";
import { FadeIn } from "@/components/motion";
import { RequestStatusBadge } from "@/components/request-status";
import { REQUEST_STATUSES, type RequestStatus } from "@/db/schema";
import { Link } from "@/i18n/navigation";
import { todayISO } from "@/lib/dates";
import { isOverdue } from "@/lib/request-rules";
import { requireUser } from "@/lib/session";
import { AssignSelect } from "./assign-select";
import { countByStatus, listAssignees, listRequests } from "./data";
import { StatusTabs } from "./status-tabs";

export default async function RequestsPage({
  params,
  searchParams,
}: PageProps<"/[locale]/requests">) {
  const { locale } = await params;
  setRequestLocale(locale);
  const { employee } = await requireUser(locale);
  const isAdmin = employee.role === "admin";
  const t = await getTranslations("requests");
  const format = await getFormatter();

  const sp = await searchParams;
  const status = (REQUEST_STATUSES as readonly string[]).includes(
    String(sp.status),
  )
    ? (sp.status as RequestStatus)
    : undefined;
  const scope = isAdmin ? undefined : employee.id;

  const [rows, counts, employees] = await Promise.all([
    listRequests({ status, onlyAssigneeId: scope }),
    countByStatus(scope),
    isAdmin ? listAssignees() : Promise.resolve([]),
  ]);
  const total = Object.values(counts).reduce((a, b) => a + (b ?? 0), 0);
  const today = todayISO();

  return (
    <div className="space-y-6">
      <FadeIn className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">{t("title")}</h1>
          <p className="mt-1 text-muted">
            {isAdmin ? t("subtitle", { count: total }) : t("mineSubtitle")}
          </p>
        </div>
        {isAdmin && (
          <Link href="/requests/new" className="btn-primary">
            <Plus className="size-4" /> {t("add")}
          </Link>
        )}
      </FadeIn>

      <StatusTabs active={status ?? "all"} counts={counts} total={total} />

      {rows.length === 0 ? (
        <FadeIn className="glass rounded-3xl p-10 text-center text-muted">
          {t("empty")}
        </FadeIn>
      ) : (
        <ul className="grid gap-4 md:grid-cols-2" key={status ?? "all"}>
          {rows.map((r, i) => {
            const overdue = isOverdue(r.dueDate, r.status, today);
            return (
              <FadeIn
                key={r.id}
                as="li"
                delay={Math.min(i * 0.05, 0.4)}
                className={`glass group relative flex h-full flex-col rounded-3xl p-5 transition-shadow hover:shadow-xl hover:shadow-brand-600/10 ${overdue ? "ring-1 ring-red-500/40" : ""}`}
                data-testid="request-card"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <Link
                      href={`/requests/${r.id}`}
                      className="text-xs font-semibold text-muted hover:text-brand-600"
                    >
                      {t("number", { number: r.number })}
                    </Link>
                    <p className="font-semibold">{r.clientName}</p>
                  </div>
                  <RequestStatusBadge status={r.status} />
                </div>
                <Link
                  href={`/requests/${r.id}`}
                  className="mt-2 line-clamp-2 flex-1 text-sm hover:text-brand-600"
                >
                  {r.description}
                </Link>
                <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-soft pt-3 text-sm">
                  <span
                    className={`flex items-center gap-1.5 ${overdue ? "font-semibold text-red-600 dark:text-red-400" : "text-muted"}`}
                  >
                    <CalendarClock className="size-4" />
                    {r.dueDate
                      ? format.dateTime(
                          new Date(`${r.dueDate}T00:00:00+05:00`),
                          { day: "numeric", month: "long" },
                        )
                      : t("noDue")}
                    {overdue && ` · ${t("overdue")}`}
                  </span>
                  {!isAdmin && (
                    <span className="flex items-center gap-1.5 text-muted">
                      <UserRound className="size-4" />{" "}
                      {r.assigneeName ?? t("noAssignee")}
                    </span>
                  )}
                </div>
                {isAdmin && (
                  <div className="mt-3">
                    <AssignSelect
                      requestId={r.id}
                      value={r.assigneeId}
                      employees={employees}
                      compact
                    />
                  </div>
                )}
              </FadeIn>
            );
          })}
        </ul>
      )}
    </div>
  );
}
