"use client";

import {
  Armchair,
  ImageUp,
  Loader2,
  MousePointer2,
  Search,
  Shuffle,
  SquareDashed,
  Trash2,
} from "lucide-react";
import { motion } from "motion/react";
import { useTranslations } from "next-intl";
import { useMemo, useRef, useState, useTransition } from "react";
import type { OfficeZone } from "@/db/schema";
import type { SeatRow } from "@/lib/office-data";
import {
  clamp01,
  GENERATED_PLAN,
  nextSeatNumber,
  pcCodeFor,
  rectFromPoints,
  seatCode,
} from "@/lib/office-layout";
import {
  generateRandomPlan,
  moveSeat,
  type OfficeError,
  saveSeat,
  saveZone,
} from "./actions";
import { LivePeople } from "./live-people";
import {
  GeneratedBackdrop,
  initials,
  SEAT_STYLE,
  ZONE_STYLE,
} from "./plan-parts";
import { SidePanel } from "./side-panel";

export type PlanInfo = {
  imageUrl: string | null;
  width: number;
  height: number;
};
export type EmployeeOption = { id: string; fullName: string; position: string };
export type Selection = { type: "seat" | "zone"; id: string } | null;
type Mode = "select" | "seat" | "zone";
type Pt = { x: number; y: number };

type Drag =
  | { kind: "seat"; id: string; start: Pt; orig: Pt; moved: boolean }
  | { kind: "zone"; id: string; start: Pt; orig: OfficeZone; moved: boolean }
  | { kind: "resize"; id: string; start: Pt; orig: OfficeZone; moved: boolean }
  | { kind: "draw"; start: Pt };

export function OfficePlan(props: {
  plan: PlanInfo;
  seats: SeatRow[];
  zones: OfficeZone[];
  employees: EmployeeOption[];
  isAdmin: boolean;
}) {
  const { isAdmin, employees } = props;
  const t = useTranslations("office");
  const [plan, setPlan] = useState(props.plan);
  const [seats, setSeats] = useState(props.seats);
  const [zones, setZones] = useState(props.zones);
  const [mode, setMode] = useState<Mode>("select");
  const [selected, setSelected] = useState<Selection>(null);
  const [draft, setDraft] = useState<ReturnType<typeof rectFromPoints> | null>(
    null,
  );
  const [query, setQuery] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, startBusy] = useTransition();
  const [confirmRandom, setConfirmRandom] = useState(false);
  const canvas = useRef<HTMLDivElement>(null);
  const drag = useRef<Drag | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  const q = query.trim().toLowerCase();
  const found = useMemo(
    () =>
      new Set(
        q
          ? seats
              .filter((s) => s.employeeName?.toLowerCase().includes(q))
              .map((s) => s.id)
          : [],
      ),
    [seats, q],
  );
  const freeCount = seats.filter((s) => !s.employeeId).length;

  const showError = (code: OfficeError | string) =>
    setError(t(`errors.${code}` as "errors.unknown"));

  function toFrac(e: { clientX: number; clientY: number }): Pt {
    const r = canvas.current?.getBoundingClientRect();
    if (!r) return { x: 0, y: 0 };
    return {
      x: clamp01((e.clientX - r.left) / r.width),
      y: clamp01((e.clientY - r.top) / r.height),
    };
  }

  function capture(e: React.PointerEvent) {
    canvas.current?.setPointerCapture(e.pointerId);
  }

  /* ───────── pointer handlers ───────── */

  function onCanvasDown(e: React.PointerEvent) {
    if (e.button !== 0) return;
    setError(null);
    const p = toFrac(e);
    if (!isAdmin || mode === "select") {
      setSelected(null);
      return;
    }
    if (mode === "seat") {
      const n = nextSeatNumber([
        ...seats.map((s) => s.code),
        ...seats.map((s) => s.pcCode ?? ""),
      ]);
      startBusy(async () => {
        const res = await saveSeat({
          code: seatCode(n),
          pcCode: pcCodeFor(n),
          x: p.x,
          y: p.y,
        });
        if (!res.ok) return showError(res.error);
        setSeats(res.seats);
        setSelected({ type: "seat", id: res.id });
      });
      return;
    }
    // mode === "zone": start drawing a rectangle
    capture(e);
    drag.current = { kind: "draw", start: p };
    setDraft(rectFromPoints(p, p));
  }

  function onSeatDown(e: React.PointerEvent, seat: SeatRow) {
    if (e.button !== 0) return;
    e.stopPropagation();
    setError(null);
    setSelected({ type: "seat", id: seat.id });
    if (!isAdmin || mode !== "select") return;
    capture(e);
    drag.current = {
      kind: "seat",
      id: seat.id,
      start: toFrac(e),
      orig: { x: seat.x, y: seat.y },
      moved: false,
    };
  }

  function onZoneDown(e: React.PointerEvent, zone: OfficeZone, resize = false) {
    if (e.button !== 0 || !isAdmin || mode !== "select") return;
    e.stopPropagation();
    setError(null);
    setSelected({ type: "zone", id: zone.id });
    capture(e);
    drag.current = {
      kind: resize ? "resize" : "zone",
      id: zone.id,
      start: toFrac(e),
      orig: zone,
      moved: false,
    };
  }

  function onMove(e: React.PointerEvent) {
    const d = drag.current;
    if (!d) return;
    const p = toFrac(e);
    if (d.kind === "draw") {
      setDraft(rectFromPoints(d.start, p));
      return;
    }
    const dx = p.x - d.start.x;
    const dy = p.y - d.start.y;
    if (Math.abs(dx) + Math.abs(dy) > 0.002) d.moved = true;
    if (d.kind === "seat") {
      const x = clamp01(d.orig.x + dx);
      const y = clamp01(d.orig.y + dy);
      setSeats((all) => all.map((s) => (s.id === d.id ? { ...s, x, y } : s)));
    } else if (d.kind === "zone") {
      const x = Math.min(Math.max(0, d.orig.x + dx), 1 - d.orig.w);
      const y = Math.min(Math.max(0, d.orig.y + dy), 1 - d.orig.h);
      setZones((all) => all.map((z) => (z.id === d.id ? { ...z, x, y } : z)));
    } else {
      const w = Math.min(Math.max(0.02, d.orig.w + dx), 1 - d.orig.x);
      const h = Math.min(Math.max(0.02, d.orig.h + dy), 1 - d.orig.y);
      setZones((all) => all.map((z) => (z.id === d.id ? { ...z, w, h } : z)));
    }
  }

  function onUp(e: React.PointerEvent) {
    const d = drag.current;
    drag.current = null;
    if (!d) return;
    if (d.kind === "draw") {
      const rect = rectFromPoints(d.start, toFrac(e));
      setDraft(null);
      if (rect.w < 0.02 || rect.h < 0.02) return;
      startBusy(async () => {
        const res = await saveZone({ kind: "meeting", ...rect });
        if (!res.ok) return showError(res.error);
        setZones((all) => [...all, res.zone]);
        setSelected({ type: "zone", id: res.zone.id });
      });
      return;
    }
    if (!d.moved) return;
    if (d.kind === "seat") {
      const seat = seats.find((s) => s.id === d.id);
      if (!seat) return;
      startBusy(async () => {
        const res = await moveSeat(seat.id, seat.x, seat.y);
        if (!res.ok) showError(res.error);
      });
    } else {
      const zone = zones.find((z) => z.id === d.id);
      if (!zone) return;
      startBusy(async () => {
        const res = await saveZone(zone);
        if (!res.ok) showError(res.error);
      });
    }
  }

  /* ───────── picture & random plan ───────── */

  async function onFile(file: File | undefined) {
    if (!file) return;
    setError(null);
    if (file.size > 8 * 1024 * 1024) return showError("too_big");
    let size: { width: number; height: number };
    try {
      const bmp = await createImageBitmap(file);
      size = { width: bmp.width, height: bmp.height };
      bmp.close();
    } catch {
      return showError("bad_type");
    }
    startBusy(async () => {
      const body = new FormData();
      body.set("file", file);
      body.set("width", String(size.width));
      body.set("height", String(size.height));
      const res = await fetch("/api/office-plan/image", {
        method: "POST",
        body,
      });
      const json = await res.json().catch(() => ({ error: "unknown" }));
      if (!res.ok) return showError(json.error ?? "unknown");
      setPlan({
        imageUrl: `/api/office-plan/image?v=${json.version}`,
        width: json.width,
        height: json.height,
      });
    });
  }

  function removeImage() {
    startBusy(async () => {
      const res = await fetch("/api/office-plan/image", { method: "DELETE" });
      if (!res.ok) return showError("unknown");
      setPlan({ imageUrl: null, ...GENERATED_PLAN });
    });
  }

  function randomPlan() {
    setConfirmRandom(false);
    startBusy(async () => {
      const res = await generateRandomPlan();
      if (!res.ok) return showError(res.error);
      setSeats(res.seats);
      setZones(res.zones);
      setSelected(null);
    });
  }

  const selSeat =
    selected?.type === "seat"
      ? seats.find((s) => s.id === selected.id)
      : undefined;
  const selZone =
    selected?.type === "zone"
      ? zones.find((z) => z.id === selected.id)
      : undefined;
  const hint = !isAdmin ? t("hints.view") : t(`hints.${mode}`);

  return (
    <div className="grid gap-6 xl:grid-cols-[1fr_20rem]">
      <div className="space-y-3">
        {/* toolbar */}
        <div className="flex flex-wrap items-center gap-2">
          {isAdmin && (
            <div
              className="glass inline-flex rounded-2xl p-1 text-sm font-medium"
              role="toolbar"
            >
              {(
                [
                  ["select", MousePointer2],
                  ["seat", Armchair],
                  ["zone", SquareDashed],
                ] as const
              ).map(([m, Icon]) => (
                <button
                  key={m}
                  type="button"
                  aria-pressed={mode === m}
                  onClick={() => setMode(m)}
                  className={`relative flex items-center gap-1.5 rounded-xl px-3 py-2 transition-colors ${mode === m ? "text-white" : "hover:text-brand-600"}`}
                >
                  {mode === m && (
                    <motion.span
                      layoutId="plan-mode"
                      className="absolute inset-0 -z-10 rounded-xl bg-gradient-to-r from-brand-500 to-brand-700"
                      transition={{
                        type: "spring",
                        stiffness: 420,
                        damping: 34,
                      }}
                    />
                  )}
                  <Icon className="size-4" />
                  {t(`modes.${m}`)}
                </button>
              ))}
            </div>
          )}
          <label className="group relative ml-auto flex min-w-56 flex-1 items-center sm:max-w-xs">
            <Search className="pointer-events-none absolute left-3 size-4 text-muted" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t("search")}
              aria-label={t("search")}
              className="field-input glass !py-2"
            />
          </label>
        </div>

        <p className="flex items-center gap-2 text-sm text-muted">
          {busy && <Loader2 className="size-4 animate-spin" />}
          {hint}
        </p>
        {error && (
          <p
            role="alert"
            className="rounded-xl bg-red-500/10 px-3 py-2 text-sm text-red-600 dark:text-red-400"
          >
            {error}
          </p>
        )}

        {/* the plan */}
        <div
          ref={canvas}
          onPointerDown={onCanvasDown}
          onPointerMove={onMove}
          onPointerUp={onUp}
          onPointerCancel={onUp}
          style={{ aspectRatio: `${plan.width} / ${plan.height}` }}
          className={`@container relative w-full touch-none select-none overflow-hidden rounded-3xl border border-soft bg-white/40 shadow-xl shadow-black/5 dark:bg-slate-900/40 ${isAdmin && mode !== "select" ? "cursor-crosshair" : ""}`}
          data-testid="office-canvas"
        >
          {plan.imageUrl ? (
            // biome-ignore lint/performance/noImgElement: private picture served by our API, exact size needed
            <img
              src={plan.imageUrl}
              alt={t("title")}
              draggable={false}
              className="pointer-events-none absolute inset-0 size-full object-fill"
            />
          ) : (
            <GeneratedBackdrop />
          )}

          {zones.map((z) => {
            const style = ZONE_STYLE[z.kind];
            const Icon = style.icon;
            const isSel = selected?.type === "zone" && selected.id === z.id;
            return (
              <div
                key={z.id}
                onPointerDown={(e) => onZoneDown(e, z)}
                style={{
                  left: `${z.x * 100}%`,
                  top: `${z.y * 100}%`,
                  width: `${z.w * 100}%`,
                  height: `${z.h * 100}%`,
                }}
                className={`absolute flex items-start gap-1 rounded-[0.6cqw] border-2 p-[0.6cqw] text-[clamp(8px,1.05cqw,14px)] font-semibold transition-shadow ${style.box} ${isAdmin && mode === "select" ? "cursor-move" : "pointer-events-none"} ${isSel ? "shadow-[0_0_0_3px_var(--color-brand-500)]" : ""}`}
                data-testid="office-zone"
              >
                <span className="flex min-w-0 items-center gap-1 rounded-md bg-white/85 px-1 py-px shadow-sm dark:bg-slate-900/80">
                  <Icon className="size-[1.3em] shrink-0" />
                  <span className="truncate">
                    {z.label || t(`zones.${z.kind}`)}
                  </span>
                </span>
                {isAdmin && mode === "select" && isSel && (
                  <span
                    onPointerDown={(e) => onZoneDown(e, z, true)}
                    className="absolute -bottom-1.5 -right-1.5 size-3.5 cursor-nwse-resize rounded-full border-2 border-white bg-brand-600 shadow"
                    aria-hidden
                  />
                )}
              </div>
            );
          })}

          {draft && (
            <div
              style={{
                left: `${draft.x * 100}%`,
                top: `${draft.y * 100}%`,
                width: `${draft.w * 100}%`,
                height: `${draft.h * 100}%`,
              }}
              className="pointer-events-none absolute rounded-lg border-2 border-dashed border-brand-500 bg-brand-500/10"
            />
          )}

          {seats.map((s, i) => {
            const isSel = selected?.type === "seat" && selected.id === s.id;
            const dim = q && !found.has(s.id);
            const look = SEAT_STYLE[s.employeeStatus ?? "free"];
            return (
              <motion.button
                key={s.id}
                type="button"
                onPointerDown={(e) => onSeatDown(e, s)}
                initial={{ scale: 0, opacity: 0 }}
                animate={{
                  scale: found.has(s.id) ? [1, 1.25, 1] : 1,
                  opacity: dim ? 0.3 : 1,
                }}
                transition={
                  found.has(s.id)
                    ? {
                        scale: {
                          repeat: Number.POSITIVE_INFINITY,
                          duration: 1.2,
                        },
                      }
                    : {
                        delay: Math.min(i * 0.03, 0.4),
                        type: "spring",
                        stiffness: 380,
                        damping: 22,
                      }
                }
                style={{ left: `${s.x * 100}%`, top: `${s.y * 100}%` }}
                className={`absolute z-10 flex aspect-square w-[4.2%] min-w-7 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full text-[clamp(8px,1.1cqw,14px)] font-bold shadow-lg ${look} ${isSel ? "outline-3 outline-offset-2 outline-brand-500" : ""} ${isAdmin && mode === "select" ? "cursor-grab active:cursor-grabbing" : "cursor-pointer"} ${isAdmin && mode === "zone" ? "pointer-events-none" : ""}`}
                aria-label={`${t("seat", { code: s.code })}${s.employeeName ? ` — ${s.employeeName}` : ` — ${t("free")}`}`}
                title={`${t("seat", { code: s.code })}${s.pcCode ? ` · ${s.pcCode}` : ""}\n${s.employeeName ?? t("free")}`}
                data-testid="office-seat"
              >
                {s.employeeName ? initials(s.employeeName) : s.code}
                {s.employeeName && (
                  <span className="pointer-events-none absolute top-full mt-[0.3cqw] whitespace-nowrap rounded bg-black/55 px-1 text-[clamp(7px,0.85cqw,11px)] font-semibold text-white">
                    {s.code}
                  </span>
                )}
              </motion.button>
            );
          })}
          <LivePeople
            highlight={
              new Set(
                seats
                  .filter((s) => found.has(s.id) && s.employeeId)
                  .map((s) => s.employeeId as string),
              )
            }
          />
        </div>

        {/* picture controls */}
        {isAdmin && (
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <input
              ref={fileInput}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="hidden"
              onChange={(e) => {
                onFile(e.target.files?.[0]);
                e.target.value = "";
              }}
              data-testid="plan-file"
            />
            <button
              type="button"
              disabled={busy}
              onClick={() => fileInput.current?.click()}
              className="btn-primary !py-2"
            >
              <ImageUp className="size-4" /> {t("upload")}
            </button>
            <span className="text-xs text-muted">{t("uploadHint")}</span>
            {plan.imageUrl ? (
              <button
                type="button"
                disabled={busy}
                onClick={removeImage}
                className="ml-auto inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-muted hover:bg-red-500/10 hover:text-red-600"
              >
                <Trash2 className="size-4" /> {t("removeImage")}
              </button>
            ) : confirmRandom ? (
              <span className="ml-auto flex flex-wrap items-center gap-2 rounded-2xl bg-amber-500/10 px-3 py-2 text-amber-800 dark:text-amber-200">
                {t("randomConfirm")}
                <button
                  type="button"
                  onClick={randomPlan}
                  className="rounded-lg bg-amber-600 px-2.5 py-1 font-semibold text-white"
                >
                  {t("randomYes")}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmRandom(false)}
                  className="px-2 py-1 font-medium"
                >
                  {t("close")}
                </button>
              </span>
            ) : (
              <button
                type="button"
                disabled={busy}
                onClick={() => setConfirmRandom(true)}
                className="ml-auto inline-flex items-center gap-1.5 rounded-xl px-3 py-2 font-medium hover:bg-brand-500/10 hover:text-brand-600"
              >
                <Shuffle className="size-4" /> {t("random")}
              </button>
            )}
          </div>
        )}
        {!plan.imageUrl && (
          <p className="text-xs text-muted">{t("generatedNote")}</p>
        )}
      </div>

      <SidePanel
        isAdmin={isAdmin}
        seat={selSeat}
        zone={selZone}
        seats={seats}
        employees={employees}
        freeCount={freeCount}
        onSeats={(next, keepId) => {
          setSeats(next);
          if (keepId === null) setSelected(null);
        }}
        onZone={(z) =>
          setZones((all) => all.map((x) => (x.id === z.id ? z : x)))
        }
        onZoneDeleted={(id) => {
          setZones((all) => all.filter((x) => x.id !== id));
          setSelected(null);
        }}
        onClose={() => setSelected(null)}
      />
    </div>
  );
}
