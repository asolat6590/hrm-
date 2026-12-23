"use client";

import { ClipboardList, MapPin, Pencil, Phone, Search } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useTranslations } from "next-intl";
import { useDeferredValue, useMemo, useState } from "react";
import { MapView } from "@/components/map-view";
import { Link } from "@/i18n/navigation";
import type { ClientRow } from "./data";

export function ClientList({ rows }: { rows: ClientRow[] }) {
  const t = useTranslations("clients");
  const [query, setQuery] = useState("");
  const q = useDeferredValue(query).trim().toLowerCase();
  const shown = useMemo(
    () =>
      q
        ? rows.filter((r) =>
            [r.name, r.phone, r.address].some((v) =>
              v.toLowerCase().includes(q),
            ),
          )
        : rows,
    [rows, q],
  );
  const markers = useMemo(
    () =>
      shown.map((r) => ({
        id: r.id,
        lat: r.lat,
        lng: r.lng,
        title: r.name,
        subtitle: r.address,
      })),
    [shown],
  );

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_1.1fr]">
      <div className="space-y-4">
        <label className="group relative flex items-center">
          <Search className="pointer-events-none absolute left-3 size-4 text-muted group-focus-within:text-brand-600" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t("search")}
            aria-label={t("search")}
            className="field-input glass"
          />
        </label>
        <motion.ul layout className="space-y-3">
          <AnimatePresence mode="popLayout">
            {shown.map((r, i) => (
              <motion.li
                key={r.id}
                layout
                initial={{ opacity: 0, x: -16 }}
                animate={{ opacity: 1, x: 0, transition: { delay: i * 0.05 } }}
                exit={{ opacity: 0, scale: 0.96 }}
                className="glass group rounded-3xl p-4 transition-shadow hover:shadow-xl hover:shadow-brand-600/10"
                data-testid="client-card"
              >
                <div className="flex items-start gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold">{r.name}</p>
                    <p className="mt-1 flex items-center gap-1.5 text-sm text-muted">
                      <Phone className="size-3.5 shrink-0" />
                      <a
                        href={`tel:${r.phone.replace(/[^\d+]/g, "")}`}
                        className="hover:text-brand-600"
                      >
                        {r.phone}
                      </a>
                    </p>
                    <p className="mt-0.5 flex items-center gap-1.5 text-sm text-muted">
                      <MapPin className="size-3.5 shrink-0" /> {r.address}
                    </p>
                  </div>
                  <Link
                    href={`/clients/${r.id}/edit`}
                    aria-label={`${t("edit")}: ${r.name}`}
                    className="rounded-xl p-2 text-muted transition hover:bg-brand-500/10 hover:text-brand-600"
                  >
                    <Pencil className="size-4" />
                  </Link>
                </div>
                <p className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-soft px-2.5 py-0.5 text-xs font-medium">
                  <ClipboardList className="size-3.5" />
                  {t("openRequests", { count: Number(r.openRequests) })}
                </p>
              </motion.li>
            ))}
          </AnimatePresence>
        </motion.ul>
        {shown.length === 0 && (
          <p className="py-8 text-center text-muted">{t("empty")}</p>
        )}
      </div>

      <div className="lg:sticky lg:top-24 lg:self-start">
        <h2 className="mb-3 text-sm font-semibold uppercase tracking-wider text-muted">
          {t("onMap")}
        </h2>
        <MapView
          markers={markers}
          className="h-[28rem] shadow-xl shadow-black/5"
        />
      </div>
    </div>
  );
}
