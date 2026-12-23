"use client";

import "maplibre-gl/dist/maplibre-gl.css";
import { Building2, Car, Footprints, Radio } from "lucide-react";
import type { GeoJSONSource, Marker, Map as MLMap } from "maplibre-gl";
import { useTranslations } from "next-intl";
import { useEffect, useMemo, useRef, useState } from "react";
import { STYLE_DARK, STYLE_LIGHT, WORKER_URL } from "@/components/map-view";
import {
  ageSeconds,
  useLivePositions,
  useTracked,
} from "@/components/use-live-positions";
import { distanceM } from "@/lib/simulation";
import { TrackedPanel } from "./tracked-panel";

type Lib = typeof import("maplibre-gl");
type LatLng = { lat: number; lng: number };
type Office = LatLng & { name: string };

const AMBER = "#f59e0b";
const BLUE = "#2563eb";
const MOVE_MS = 2800;

function initials(name: string) {
  return name
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0])
    .join("")
    .toUpperCase();
}

/** Marker element built with textContent only (no HTML injection). */
function personEl(name: string, label: string, color: string) {
  const root = document.createElement("div");
  root.style.cssText =
    "display:flex;flex-direction:column;align-items:center;cursor:pointer";
  const dot = document.createElement("div");
  dot.textContent = initials(name);
  dot.style.cssText = `width:34px;height:34px;border-radius:999px;background:${color};color:#fff;font:700 12px/34px system-ui;text-align:center;border:3px solid #fff;box-shadow:0 4px 14px rgba(0,0,0,.35)`;
  const tag = document.createElement("div");
  tag.className = "live-tag";
  tag.textContent = label;
  tag.style.cssText =
    "margin-top:3px;padding:1px 6px;border-radius:6px;background:rgba(0,0,0,.7);color:#fff;font:600 11px system-ui;white-space:nowrap";
  root.append(dot, tag);
  return root;
}

function officeEl(name: string) {
  // MapLibre positions the marker root itself (absolute) — style only children.
  const root = document.createElement("div");
  const inner = document.createElement("div");
  inner.style.cssText = "position:relative";
  root.append(inner);
  const box = document.createElement("div");
  box.title = name;
  box.style.cssText =
    "width:44px;height:44px;border-radius:14px;background:linear-gradient(135deg,#7c7cf7,#4338ca);border:3px solid #fff;box-shadow:0 6px 18px rgba(67,56,202,.45);display:grid;place-items:center;color:#fff;font:700 18px system-ui";
  box.textContent = "🏢";
  const badge = document.createElement("div");
  badge.className = "office-count";
  badge.style.cssText =
    "position:absolute;top:-8px;right:-10px;min-width:22px;height:22px;padding:0 5px;border-radius:999px;background:#22c55e;color:#fff;font:700 12px/22px system-ui;text-align:center;border:2px solid #fff";
  inner.append(box, badge);
  return root;
}

function flagEl(text: string) {
  const el = document.createElement("div");
  el.textContent = `🏁 ${text}`;
  el.style.cssText =
    "padding:3px 8px;border-radius:8px;background:#fff;color:#111;font:600 11px system-ui;border:2px solid #f59e0b;box-shadow:0 3px 10px rgba(0,0,0,.25);white-space:nowrap";
  return el;
}

export function LiveMap({ office: officeProp }: { office: Office }) {
  // Primitive deps: a new props object must not recreate the map.
  const { lat: officeLat, lng: officeLng, name: officeName } = officeProp;
  const office = useMemo(
    () => ({ lat: officeLat, lng: officeLng, name: officeName }),
    [officeLat, officeLng, officeName],
  );
  const t = useTranslations("map");
  const tr = useTranslations("map.reasons");
  const box = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState<{ map: MLMap; ml: Lib } | null>(null);
  const { data, isError } = useLivePositions();
  const people = useRef(
    new Map<string, { marker: Marker; pos: LatLng; anim?: number }>(),
  );
  const flags = useRef(new Map<string, Marker>());
  const officeMarker = useRef<Marker | null>(null);
  const fitted = useRef(false);

  const { data: tracked } = useTracked();
  const [follow, setFollow] = useState<string | null>(null);

  // Everyone with coordinates gets a marker; a person followed by phone may
  // be "in the office" by status at the same time.
  const mapped = useMemo(
    () =>
      (data?.positions ?? []).filter(
        (p) => p.kind === "outdoor" && p.lat != null && p.lng != null,
      ),
    [data],
  );
  const inside = useMemo(
    () => (data?.positions ?? []).filter((p) => p.status === "in_office"),
    [data],
  );
  const outside = useMemo(
    () => mapped.filter((p) => p.status === "out_of_office"),
    [mapped],
  );

  // Create the map once.
  useEffect(() => {
    let map: MLMap | null = null;
    let cancelled = false;
    import("maplibre-gl").then((ml) => {
      if (cancelled || !box.current) return;
      ml.setWorkerUrl(WORKER_URL);
      const dark = window.matchMedia("(prefers-color-scheme: dark)").matches;
      map = new ml.Map({
        container: box.current,
        style: dark ? STYLE_DARK : STYLE_LIGHT,
        center: [office.lng, office.lat],
        zoom: 12,
        attributionControl: { compact: true },
      });
      map.addControl(
        new ml.NavigationControl({ showCompass: false }),
        "top-right",
      );
      map.on("load", () => {
        map?.addSource("routes", {
          type: "geojson",
          data: { type: "FeatureCollection", features: [] },
        });
        map?.addLayer({
          id: "routes",
          type: "line",
          source: "routes",
          paint: {
            "line-color": AMBER,
            "line-width": 3,
            "line-dasharray": [1.5, 1.5],
            "line-opacity": 0.85,
          },
        });
        map?.addSource("tracks", {
          type: "geojson",
          data: { type: "FeatureCollection", features: [] },
        });
        map?.addLayer({
          id: "tracks",
          type: "line",
          source: "tracks",
          layout: { "line-join": "round", "line-cap": "round" },
          paint: {
            "line-color": BLUE,
            "line-width": 4,
            "line-opacity": 0.75,
          },
        });
        // Dragging the map by hand turns "follow" off.
        map?.on("dragstart", () => setFollow(null));
        if (map) setReady({ map, ml });
      });
      officeMarker.current = new ml.Marker({ element: officeEl(office.name) })
        .setLngLat([office.lng, office.lat])
        .addTo(map);
    });
    return () => {
      cancelled = true;
      for (const p of people.current.values()) {
        if (p.anim) cancelAnimationFrame(p.anim);
        p.marker.remove();
      }
      people.current.clear();
      flags.current.clear();
      map?.remove();
      setReady(null);
    };
  }, [office]);

  // Sync markers with the latest positions; glide to the new point.
  useEffect(() => {
    if (!ready) return;
    const { map, ml } = ready;
    const reduce = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    const routes = () => {
      const features = mapped
        .filter((p) => p.target)
        .map((p) => {
          const pos = people.current.get(p.employeeId)?.pos ?? {
            lat: p.lat as number,
            lng: p.lng as number,
          };
          return {
            type: "Feature" as const,
            properties: {},
            geometry: {
              type: "LineString" as const,
              coordinates: [
                [pos.lng, pos.lat],
                [p.target?.lng as number, p.target?.lat as number],
              ],
            },
          };
        });
      (map.getSource("routes") as GeoJSONSource | undefined)?.setData({
        type: "FeatureCollection",
        features,
      });
    };

    const seen = new Set<string>();
    for (const p of mapped) {
      seen.add(p.employeeId);
      const to = { lat: p.lat as number, lng: p.lng as number };
      const label = [p.fullName.split(" ")[0], p.reason && tr(p.reason)]
        .filter(Boolean)
        .join(" · ");
      let item = people.current.get(p.employeeId);
      if (!item) {
        const el = personEl(p.fullName, label, p.phoneTracking ? BLUE : AMBER);
        el.addEventListener("click", () =>
          map.flyTo({
            center: [item?.pos.lng ?? to.lng, item?.pos.lat ?? to.lat],
            zoom: 15,
          }),
        );
        item = {
          marker: new ml.Marker({ element: el, anchor: "top" })
            .setLngLat([to.lng, to.lat])
            .addTo(map),
          pos: to,
        };
        people.current.set(p.employeeId, item);
      } else {
        const tag = item.marker.getElement().querySelector(".live-tag");
        if (tag) tag.textContent = label;
        if (item.anim) cancelAnimationFrame(item.anim);
        const from = item.pos;
        const started = performance.now();
        const current = item;
        const frame = (now: number) => {
          const k = reduce ? 1 : Math.min(1, (now - started) / MOVE_MS);
          current.pos = {
            lat: from.lat + (to.lat - from.lat) * k,
            lng: from.lng + (to.lng - from.lng) * k,
          };
          current.marker.setLngLat([current.pos.lng, current.pos.lat]);
          routes();
          if (k < 1) current.anim = requestAnimationFrame(frame);
        };
        current.anim = requestAnimationFrame(frame);
      }
      // Destination flag for a client visit.
      if (p.target) {
        const flag = flags.current.get(p.employeeId);
        if (!flag) {
          flags.current.set(
            p.employeeId,
            new ml.Marker({
              element: flagEl(
                `№${p.target.requestNumber} · ${p.target.clientName}`,
              ),
              anchor: "bottom",
            })
              .setLngLat([p.target.lng, p.target.lat])
              .addTo(map),
          );
        } else flag.setLngLat([p.target.lng, p.target.lat]);
      }
    }
    for (const [id, item] of people.current) {
      if (seen.has(id)) continue;
      if (item.anim) cancelAnimationFrame(item.anim);
      item.marker.remove();
      people.current.delete(id);
    }
    for (const [id, flag] of flags.current) {
      if (mapped.some((p) => p.employeeId === id && p.target)) continue;
      flag.remove();
      flags.current.delete(id);
    }
    routes();

    const badge = officeMarker.current
      ?.getElement()
      .querySelector(".office-count");
    if (badge) badge.textContent = String(inside.length);

    if (!fitted.current && data) {
      fitted.current = true;
      const bounds = new ml.LngLatBounds(
        [office.lng, office.lat],
        [office.lng, office.lat],
      );
      for (const p of mapped) {
        bounds.extend([p.lng as number, p.lat as number]);
        if (p.target) bounds.extend([p.target.lng, p.target.lat]);
      }
      map.fitBounds(bounds, { padding: 80, maxZoom: 14, duration: 800 });
    }
  }, [ready, mapped, inside, data, office, tr]);

  // Path of people followed by phone.
  useEffect(() => {
    if (!ready) return;
    (ready.map.getSource("tracks") as GeoJSONSource | undefined)?.setData({
      type: "FeatureCollection",
      features: (tracked?.people ?? [])
        .filter((p) => p.track.length > 1)
        .map((p) => ({
          type: "Feature" as const,
          properties: {},
          geometry: { type: "LineString" as const, coordinates: p.track },
        })),
    });
  }, [ready, tracked]);

  // "Follow": keep the person in the centre.
  const target = mapped.find((p) => p.employeeId === follow);
  const targetLat = target?.lat;
  const targetLng = target?.lng;
  useEffect(() => {
    if (!ready || targetLat == null || targetLng == null) return;
    ready.map.easeTo({
      center: [targetLng, targetLat],
      zoom: Math.max(ready.map.getZoom(), 15),
      duration: 1500,
    });
  }, [ready, targetLat, targetLng]);

  const fly = (p: LatLng) =>
    ready?.map.flyTo({ center: [p.lng, p.lat], zoom: 15 });

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_20rem]">
      <div
        ref={box}
        className="relative h-[70vh] min-h-96 overflow-hidden rounded-3xl border border-soft"
        data-testid="live-map"
      />

      <aside className="space-y-4">
        <div className="glass rounded-3xl p-5">
          <p className="flex items-center gap-2 text-sm text-muted">
            <Radio
              className={`size-4 ${isError ? "text-red-500" : "animate-pulse text-emerald-500"}`}
            />
            {isError ? t("offline") : t("live")}
          </p>
        </div>

        {tracked && tracked.people.length > 0 && (
          <TrackedPanel
            people={tracked.people}
            serverTime={tracked.serverTime}
            follow={follow}
            onFollow={setFollow}
          />
        )}

        <section className="glass rounded-3xl p-5">
          <h2 className="mb-3 flex items-center gap-2 font-bold">
            <Building2 className="size-4 text-status-in" />
            {t("inOffice", { count: inside.length })}
          </h2>
          {inside.length === 0 ? (
            <p className="text-sm text-muted">{t("nobody")}</p>
          ) : (
            <ul className="flex flex-wrap gap-1.5 text-sm">
              {inside.map((p) => (
                <li
                  key={p.employeeId}
                  className="rounded-full bg-status-in/15 px-2.5 py-1 font-medium"
                >
                  {p.fullName}
                </li>
              ))}
            </ul>
          )}
          <button
            type="button"
            onClick={() => fly(office)}
            className="mt-3 text-sm font-medium text-brand-600 hover:underline"
          >
            {t("showOffice")}
          </button>
        </section>

        <section className="glass rounded-3xl p-5" data-testid="outside-list">
          <h2 className="mb-3 font-bold">
            {t("outside", { count: outside.length })}
          </h2>
          {outside.length === 0 ? (
            <p className="text-sm text-muted">{t("nobody")}</p>
          ) : (
            <ul className="space-y-2">
              {outside.map((p) => {
                const pos = { lat: p.lat as number, lng: p.lng as number };
                const left = p.target ? distanceM(pos, p.target) : null;
                return (
                  <li key={p.employeeId}>
                    <button
                      type="button"
                      onClick={() => fly(pos)}
                      className="w-full rounded-2xl bg-status-out/10 px-3 py-2 text-left transition hover:bg-status-out/20"
                    >
                      <p className="flex items-center gap-1.5 font-semibold">
                        {p.target ? (
                          <Car className="size-4" />
                        ) : (
                          <Footprints className="size-4" />
                        )}
                        {p.fullName}
                      </p>
                      <p className="text-xs text-muted">
                        {p.reason ? tr(p.reason) : ""}
                        {p.target &&
                          ` · №${p.target.requestNumber} ${p.target.clientName} · ${
                            left !== null && left < 40
                              ? t("arrived")
                              : t("kmLeft", {
                                  km: ((left ?? 0) / 1000).toFixed(1),
                                })
                          }`}
                      </p>
                      <p className="text-xs text-muted">
                        {t("updated", {
                          seconds: ageSeconds(p.recordedAt, data?.serverTime),
                        })}{" "}
                        · {t(`sources.${p.source}`)}
                      </p>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </aside>
    </div>
  );
}
