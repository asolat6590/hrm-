import { ArrowLeft, CalendarClock, MapPin, Phone } from "lucide-react";
import { notFound } from "next/navigation";
import {
  getFormatter,
  getTranslations,
  setRequestLocale,
} from "next-intl/server";
import { MapView } from "@/components/map-view";
import { FadeIn } from "@/components/motion";
import { RequestStatusBadge } from "@/components/request-status";
import { Link, redirect } from "@/i18n/navigation";
import { todayISO } from "@/lib/dates";
import { isOverdue, statusOptions } from "@/lib/request-rules";
import { requireUser } from "@/lib/session";
import { AssignSelect } from "../assign-select";
import { getRequest, listAssignees } from "../data";
import { StatusButtons } from "../status-buttons";

export default async function RequestPage({
  params,
}: PageProps<"/[locale]/requests/[id]">) {
  const { locale, id } = await params;
  setRequestLocale(locale);
  const { employee } = await requireUser(locale);
  const isAdmin = employee.role === "admin";
  const r = await getRequest(id);
  if (!r) notFound();
  // Employees see only requests where they are responsible.
  if (!isAdmin && r.assigneeId !== employee.id)
    redirect({ href: "/requests", locale });

  const t = await getTranslations("requests");
  const format = await getFormatter();
  const employees = isAdmin ? await listAssignees() : [];
  const options = statusOptions(employee.role, !!r.assigneeId);
  const overdue = isOverdue(r.dueDate, r.status, todayISO());

  return (
    <div className="space-y-6">
      <Link
        href="/requests"
        className="inline-flex items-center gap-1.5 text-sm text-muted hover:text-brand-600"
      >
        <ArrowLeft className="size-4" /> {t("title")}
      </Link>

      <div className="grid gap-6 lg:grid-cols-[1.2fr_1fr]">
        <FadeIn className="glass space-y-6 rounded-3xl p-6 sm:p-8">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-sm font-semibold text-muted">
                {t("number", { number: r.number })}
              </p>
              <h1 className="text-2xl font-bold tracking-tight">
                {r.clientName}
              </h1>
            </div>
            <RequestStatusBadge status={r.status} />
          </div>
          <p className="whitespace-pre-line leading-relaxed">{r.description}</p>

          <dl className="grid gap-4 border-t border-soft pt-5 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-muted">{t("due")}</dt>
              <dd
                className={`mt-1 flex items-center gap-1.5 font-medium ${overdue ? "text-red-600 dark:text-red-400" : ""}`}
              >
                <CalendarClock className="size-4" />
                {r.dueDate
                  ? format.dateTime(new Date(`${r.dueDate}T00:00:00+05:00`), {
                      day: "numeric",
                      month: "long",
                      year: "numeric",
                    })
                  : t("noDue")}
                {overdue && ` · ${t("overdue")}`}
              </dd>
            </div>
            <div>
              <dt className="text-muted">{t("created")}</dt>
              <dd className="mt-1 font-medium">
                {format.dateTime(r.createdAt, {
                  day: "numeric",
                  month: "long",
                  hour: "2-digit",
                  minute: "2-digit",
                })}
              </dd>
            </div>
          </dl>

          <section className="space-y-2 border-t border-soft pt-5">
            <h2 className="text-sm font-semibold">{t("assignee")}</h2>
            {isAdmin ? (
              <AssignSelect
                requestId={r.id}
                value={r.assigneeId}
                employees={employees}
              />
            ) : (
              <p>{r.assigneeName ?? t("noAssignee")}</p>
            )}
          </section>

          <section className="space-y-2 border-t border-soft pt-5">
            <h2 className="text-sm font-semibold">{t("changeStatus")}</h2>
            {options.length > 0 ? (
              <StatusButtons
                requestId={r.id}
                current={r.status}
                options={options}
              />
            ) : (
              <p className="text-sm text-muted">{t("errors.needs_assignee")}</p>
            )}
          </section>
        </FadeIn>

        <FadeIn delay={0.1} className="space-y-3">
          <div className="glass space-y-2 rounded-3xl p-5 text-sm">
            <p className="flex items-center gap-2">
              <MapPin className="size-4 text-muted" /> {r.clientAddress}
            </p>
            <a
              href={`tel:${r.clientPhone.replace(/[^\d+]/g, "")}`}
              className="flex items-center gap-2 hover:text-brand-600"
            >
              <Phone className="size-4 text-muted" /> {r.clientPhone}
            </a>
          </div>
          <MapView
            markers={[
              {
                id: r.clientId,
                lat: r.clientLat,
                lng: r.clientLng,
                title: r.clientName,
                subtitle: r.clientAddress,
              },
            ]}
            className="h-80 lg:h-[24rem]"
          />
        </FadeIn>
      </div>
    </div>
  );
}
