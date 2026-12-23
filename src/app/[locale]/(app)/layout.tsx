import { Building2 } from "lucide-react";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { ViewTransition } from "react";
import { Avatar } from "@/components/avatar";
import { LanguageSwitcher } from "@/components/language-switcher";
import { LocationReporter } from "@/components/location-reporter";
import { LogoutButton } from "@/components/logout-button";
import { NavLinks } from "@/components/nav-links";
import { PhoneTracker } from "@/components/phone-tracker";
import { QueryProvider } from "@/components/query-provider";
import { Link } from "@/i18n/navigation";
import { closeStaleDays, getSettings } from "@/lib/attendance-server";
import { requireUser } from "@/lib/session";
import { CheckInGate } from "./check-in-gate";

export default async function AppLayout({
  children,
  params,
}: LayoutProps<"/[locale]">) {
  const { locale } = await params;
  setRequestLocale(locale);
  const { employee } = await requireUser(locale);
  const t = await getTranslations("common");

  // Employees must press "Я пришёл" before they can use the site.
  // (Admins are not checked in — they watch attendance instead.)
  const closed =
    employee.role === "employee" ? await closeStaleDays(employee.id) : 0;
  const mustCheckIn =
    employee.role === "employee" &&
    (closed > 0 || employee.status === "off_work");
  // Phones report location only while out of the office (CLAUDE.md §6).
  // The person followed by phone reports the whole work day (PhoneTracker).
  const followByPhone = !mustCheckIn && employee.phoneTracking;
  const reportLocation =
    !mustCheckIn && !followByPhone && employee.status === "out_of_office";
  const locationInterval = reportLocation
    ? (await getSettings()).locationIntervalMinutes
    : 0;

  return (
    <QueryProvider>
      <div className="flex min-h-dvh flex-col">
        <header className="sticky top-0 z-30 px-3 pt-3 sm:px-6">
          <div className="glass mx-auto flex max-w-6xl items-center gap-3 rounded-2xl px-3 py-2 shadow-lg shadow-black/[0.03]">
            <Link href="/" className="flex items-center gap-2 pr-2 font-bold">
              <span className="grid size-8 place-items-center rounded-xl bg-gradient-to-br from-brand-400 to-brand-700 text-white">
                <Building2 className="size-4" />
              </span>
              <span className="hidden whitespace-nowrap lg:inline">
                {t("appName")}
              </span>
            </Link>
            {!mustCheckIn && <NavLinks isAdmin={employee.role === "admin"} />}
            <div className="ml-auto flex items-center gap-2">
              {reportLocation && (
                <LocationReporter
                  employeeId={employee.id}
                  intervalMinutes={locationInterval}
                />
              )}
              <LanguageSwitcher />
              <div className="hidden items-center gap-2 border-l border-soft pl-3 xl:flex">
                <Avatar name={employee.fullName} />
                <div className="leading-tight">
                  <p
                    className="text-sm font-semibold"
                    data-testid="current-user"
                  >
                    {employee.fullName}
                  </p>
                  <p className="text-xs text-muted" data-testid="current-role">
                    {t(`roles.${employee.role}`)}
                  </p>
                </div>
              </div>
              <LogoutButton />
            </div>
          </div>
        </header>
        <ViewTransition name="page">
          <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6">
            {followByPhone && <PhoneTracker employeeId={employee.id} />}
            {mustCheckIn ? <CheckInGate employee={employee} /> : children}
          </main>
        </ViewTransition>
      </div>
    </QueryProvider>
  );
}
