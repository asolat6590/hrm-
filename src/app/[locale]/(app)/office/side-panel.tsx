"use client";

import { Check, Loader2, Monitor, Trash2, X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { Field } from "@/components/field";
import { StatusBadge } from "@/components/status-badge";
import { type OfficeZone, STATUSES, ZONE_KINDS } from "@/db/schema";
import type { SeatRow } from "@/lib/office-data";
import { deleteSeat, deleteZone, saveSeat, saveZone } from "./actions";
import type { EmployeeOption } from "./office-plan";
import { SEAT_STYLE } from "./plan-parts";

type Props = {
  isAdmin: boolean;
  seat?: SeatRow;
  zone?: OfficeZone;
  seats: SeatRow[];
  employees: EmployeeOption[];
  freeCount: number;
  onSeats: (seats: SeatRow[], keepId?: string | null) => void;
  onZone: (zone: OfficeZone) => void;
  onZoneDeleted: (id: string) => void;
  onClose: () => void;
};

export function SidePanel(props: Props) {
  const { seat, zone, isAdmin } = props;
  const key = seat ? `s-${seat.id}` : zone ? `z-${zone.id}` : "none";
  return (
    <aside className="xl:sticky xl:top-24 xl:self-start">
      <AnimatePresence mode="wait">
        <motion.div
          key={key}
          initial={{ opacity: 0, x: 16 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -8 }}
          transition={{ duration: 0.2 }}
          className="glass space-y-4 rounded-3xl p-5"
          data-testid="office-panel"
        >
          {seat && isAdmin && <SeatEditor {...props} seat={seat} />}
          {seat && !isAdmin && <SeatInfo seat={seat} onClose={props.onClose} />}
          {zone && isAdmin && <ZoneEditor {...props} zone={zone} />}
          {!seat && !zone && (
            <Legend seats={props.seats.length} free={props.freeCount} />
          )}
        </motion.div>
      </AnimatePresence>
    </aside>
  );
}

function Header({ title, onClose }: { title: string; onClose: () => void }) {
  const t = useTranslations("office");
  return (
    <div className="flex items-center justify-between gap-2">
      <h2 className="text-lg font-bold">{title}</h2>
      <button
        type="button"
        onClick={onClose}
        aria-label={t("close")}
        className="rounded-lg p-1 text-muted hover:text-[var(--fg)]"
      >
        <X className="size-4" />
      </button>
    </div>
  );
}

function Feedback({ error, saved }: { error: string | null; saved: boolean }) {
  const t = useTranslations("office");
  if (error)
    return (
      <p role="alert" className="text-sm text-red-600 dark:text-red-400">
        {error}
      </p>
    );
  if (saved)
    return (
      <p className="flex items-center gap-1 text-sm text-emerald-600">
        <Check className="size-4" /> {t("saved")}
      </p>
    );
  return null;
}

function SeatEditor({
  seat,
  seats,
  employees,
  onSeats,
  onClose,
}: Props & { seat: SeatRow }) {
  const t = useTranslations("office");
  const [code, setCode] = useState(seat.code);
  const [pcCode, setPcCode] = useState(seat.pcCode ?? "");
  const [employeeId, setEmployeeId] = useState(seat.employeeId ?? "");
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [pending, start] = useTransition();
  const seatOf = new Map(
    seats
      .filter((s) => s.employeeId && s.id !== seat.id)
      .map((s) => [s.employeeId, s.code]),
  );

  function save() {
    setError(null);
    setSaved(false);
    start(async () => {
      const res = await saveSeat({
        id: seat.id,
        code,
        pcCode,
        employeeId: employeeId || null,
        x: seat.x,
        y: seat.y,
      });
      if (!res.ok) return setError(t(`errors.${res.error}`));
      onSeats(res.seats);
      setSaved(true);
    });
  }

  function remove() {
    start(async () => {
      const res = await deleteSeat(seat.id);
      if (!res.ok) return setError(t(`errors.${res.error}`));
      onSeats(
        seats.filter((s) => s.id !== seat.id),
        null,
      );
    });
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
      className="space-y-4"
    >
      <Header title={t("seat", { code: seat.code })} onClose={onClose} />
      <div className="grid grid-cols-2 gap-3">
        <Field label={t("seatCode")}>
          <input
            value={code}
            onChange={(e) => setCode(e.target.value)}
            className="field-input !pl-3"
            data-testid="seat-code"
          />
        </Field>
        <Field label={t("pcCode")} hint={t("pcHint")}>
          <input
            value={pcCode}
            onChange={(e) => setPcCode(e.target.value)}
            className="field-input !pl-3"
            data-testid="seat-pc"
          />
        </Field>
      </div>
      <Field label={t("employee")}>
        <select
          value={employeeId}
          onChange={(e) => setEmployeeId(e.target.value)}
          className="field-input !pl-3"
          data-testid="seat-employee"
        >
          <option value="">{t("free")}</option>
          {employees.map((e) => (
            <option key={e.id} value={e.id}>
              {e.fullName}
              {seatOf.has(e.id)
                ? ` (${t("seat", { code: seatOf.get(e.id) as string })})`
                : ""}
            </option>
          ))}
        </select>
      </Field>
      <Feedback error={error} saved={saved} />
      <div className="flex items-center gap-2">
        <button type="submit" disabled={pending} className="btn-primary !py-2">
          {pending && <Loader2 className="size-4 animate-spin" />}
          {t("save")}
        </button>
        <button
          type="button"
          disabled={pending}
          onClick={remove}
          className="ml-auto inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-sm text-muted hover:bg-red-500/10 hover:text-red-600"
        >
          <Trash2 className="size-4" /> {t("delete")}
        </button>
      </div>
    </form>
  );
}

function ZoneEditor({
  zone,
  onZone,
  onZoneDeleted,
  onClose,
}: Props & { zone: OfficeZone }) {
  const t = useTranslations("office");
  const [kind, setKind] = useState(zone.kind);
  const [label, setLabel] = useState(zone.label ?? "");
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [pending, start] = useTransition();

  function save() {
    setError(null);
    setSaved(false);
    start(async () => {
      const res = await saveZone({ ...zone, kind, label });
      if (!res.ok) return setError(t(`errors.${res.error}`));
      onZone(res.zone);
      setSaved(true);
    });
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
      className="space-y-4"
    >
      <Header title={zone.label || t(`zones.${zone.kind}`)} onClose={onClose} />
      <Field label={t("zoneKind")}>
        <select
          value={kind}
          onChange={(e) => setKind(e.target.value as OfficeZone["kind"])}
          className="field-input !pl-3"
          data-testid="zone-kind"
        >
          {ZONE_KINDS.map((k) => (
            <option key={k} value={k}>
              {t(`zones.${k}`)}
            </option>
          ))}
        </select>
      </Field>
      <Field label={t("zoneLabel")}>
        <input
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          maxLength={60}
          className="field-input !pl-3"
        />
      </Field>
      <Feedback error={error} saved={saved} />
      <div className="flex items-center gap-2">
        <button type="submit" disabled={pending} className="btn-primary !py-2">
          {pending && <Loader2 className="size-4 animate-spin" />}
          {t("save")}
        </button>
        <button
          type="button"
          disabled={pending}
          onClick={() =>
            start(async () => {
              const res = await deleteZone(zone.id);
              if (!res.ok) return setError(t(`errors.${res.error}`));
              onZoneDeleted(zone.id);
            })
          }
          className="ml-auto inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-sm text-muted hover:bg-red-500/10 hover:text-red-600"
        >
          <Trash2 className="size-4" /> {t("delete")}
        </button>
      </div>
    </form>
  );
}

function SeatInfo({ seat, onClose }: { seat: SeatRow; onClose: () => void }) {
  const t = useTranslations("office");
  return (
    <div className="space-y-3">
      <Header title={t("seat", { code: seat.code })} onClose={onClose} />
      {seat.pcCode && (
        <p className="flex items-center gap-2 text-sm text-muted">
          <Monitor className="size-4" /> {seat.pcCode}
        </p>
      )}
      {seat.employeeName ? (
        <div className="space-y-1">
          <p className="font-semibold">{seat.employeeName}</p>
          <p className="text-sm text-muted">{seat.employeePosition}</p>
          {seat.employeeStatus && <StatusBadge status={seat.employeeStatus} />}
        </div>
      ) : (
        <p className="text-sm text-muted">{t("free")}</p>
      )}
    </div>
  );
}

function Legend({ seats, free }: { seats: number; free: number }) {
  const t = useTranslations("office");
  const tc = useTranslations("common.statuses");
  return (
    <div className="space-y-4">
      <p className="text-sm text-muted">{t("nothingSelected")}</p>
      <p className="text-2xl font-bold">
        {t("seatsTotal", { count: seats })}{" "}
        <span className="text-base font-medium text-muted">
          · {t("freeSeats", { count: free })}
        </span>
      </p>
      <div>
        <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted">
          {t("legend")}
        </h3>
        <ul className="space-y-2 text-sm">
          {STATUSES.slice()
            .reverse()
            .map((s) => (
              <li key={s} className="flex items-center gap-2">
                <span
                  className={`size-4 rounded-full ${SEAT_STYLE[s]} !ring-2`}
                />
                {tc(s)}
              </li>
            ))}
          <li className="flex items-center gap-2">
            <span className={`size-4 rounded-full ${SEAT_STYLE.free}`} />
            {t("free")}
          </li>
        </ul>
      </div>
    </div>
  );
}
