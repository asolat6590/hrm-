import { useTranslations } from "next-intl";
import type { RequestStatus } from "@/db/schema";

export const REQUEST_STATUS_STYLE: Record<RequestStatus, string> = {
  new: "bg-sky-500/12 text-sky-700 dark:text-sky-300 ring-sky-500/25",
  assigned:
    "bg-violet-500/12 text-violet-700 dark:text-violet-300 ring-violet-500/25",
  in_progress:
    "bg-amber-500/15 text-amber-700 dark:text-amber-300 ring-amber-500/30",
  done: "bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 ring-emerald-500/25",
};

export function RequestStatusBadge({ status }: { status: RequestStatus }) {
  const t = useTranslations("requests.statuses");
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset ${REQUEST_STATUS_STYLE[status]}`}
      data-testid="request-status"
    >
      {t(status)}
    </span>
  );
}
