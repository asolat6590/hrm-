import { useTranslations } from "next-intl";
import type { Status } from "@/db/schema";

const DOT: Record<Status, string> = {
  in_office: "bg-status-in",
  out_of_office: "bg-status-out",
  off_work: "bg-status-off",
};

export function StatusBadge({ status }: { status: Status }) {
  const t = useTranslations("common.statuses");
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-soft px-2.5 py-0.5 text-xs font-medium">
      <span className="relative flex size-2">
        {status === "in_office" && (
          <span
            className={`absolute inline-flex size-full animate-ping rounded-full opacity-60 ${DOT[status]}`}
          />
        )}
        <span
          className={`relative inline-flex size-2 rounded-full ${DOT[status]}`}
        />
      </span>
      {t(status)}
    </span>
  );
}
