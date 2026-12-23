"use client";

import "maplibre-gl/dist/maplibre-gl.css";
import type { Marker, Map as MLMap } from "maplibre-gl";
import { useEffect, useRef, useState } from "react";

/**
 * City map on MapLibre GL + OpenFreeMap tiles: free, no registration, no API key.
 * - `markers`: points to show (clients; later — employees).
 * - `picker`: click on the map or drag the pin to choose a point (client address).
 */

export const TASHKENT = { lat: 41.3111, lng: 69.2797 };

export type MapMarker = {
  id: string;
  lat: number;
  lng: number;
  title: string;
  subtitle?: string;
  color?: string;
};

type LatLng = { lat: number; lng: number };

type Props = {
  markers?: MapMarker[];
  picker?: { value: LatLng | null; onChange: (v: LatLng) => void };
  className?: string;
};

export const STYLE_LIGHT = "https://tiles.openfreemap.org/styles/liberty";
export const STYLE_DARK = "https://tiles.openfreemap.org/styles/dark";
const BRAND = "#5b5bf0";
export const WORKER_URL = "/maplibre/maplibre-gl-worker.mjs";

type Lib = typeof import("maplibre-gl");

export function MapView({ markers, picker, className }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState<{ map: MLMap; ml: Lib } | null>(null);
  const onPick = useRef(picker?.onChange);
  onPick.current = picker?.onChange;
  const isPicker = !!picker;
  const initial = useRef(picker?.value ?? null);

  // Create the map once.
  useEffect(() => {
    let map: MLMap | null = null;
    let cancelled = false;
    import("maplibre-gl").then((ml) => {
      if (cancelled || !box.current) return;
      // Worker file is copied to public/ by scripts/copy-map-worker.mjs.
      ml.setWorkerUrl(WORKER_URL);
      const dark = window.matchMedia("(prefers-color-scheme: dark)").matches;
      const start = initial.current ?? TASHKENT;
      map = new ml.Map({
        container: box.current,
        style: dark ? STYLE_DARK : STYLE_LIGHT,
        center: [start.lng, start.lat],
        zoom: initial.current ? 14 : 11,
        attributionControl: { compact: true },
      });
      map.addControl(
        new ml.NavigationControl({ showCompass: false }),
        "top-right",
      );
      if (isPicker) {
        map.getCanvas().style.cursor = "crosshair";
        map.on("click", (e) =>
          onPick.current?.({ lat: e.lngLat.lat, lng: e.lngLat.lng }),
        );
      }
      setReady({ map, ml });
    });
    return () => {
      cancelled = true;
      map?.remove();
      setReady(null);
    };
  }, [isPicker]);

  // Markers with popups (text only — no HTML injection).
  useEffect(() => {
    if (!ready || !markers) return;
    const { map, ml } = ready;
    const added: Marker[] = markers.map((p) => {
      const card = document.createElement("div");
      const title = document.createElement("strong");
      title.textContent = p.title;
      card.append(title);
      if (p.subtitle) {
        const sub = document.createElement("div");
        sub.textContent = p.subtitle;
        sub.style.cssText = "font-size:12px;opacity:.75;margin-top:2px";
        card.append(sub);
      }
      return new ml.Marker({ color: p.color ?? BRAND })
        .setLngLat([p.lng, p.lat])
        .setPopup(
          new ml.Popup({ offset: 24, closeButton: false }).setDOMContent(card),
        )
        .addTo(map);
    });
    if (markers.length > 1) {
      const bounds = new ml.LngLatBounds();
      for (const p of markers) bounds.extend([p.lng, p.lat]);
      map.fitBounds(bounds, { padding: 60, maxZoom: 14, duration: 900 });
    } else if (markers.length === 1) {
      map.easeTo({
        center: [markers[0].lng, markers[0].lat],
        zoom: 14,
        duration: 900,
      });
    }
    return () => {
      for (const m of added) m.remove();
    };
  }, [ready, markers]);

  // Draggable pin for the picker.
  const pin = useRef<Marker | null>(null);
  const lat = picker?.value?.lat;
  const lng = picker?.value?.lng;
  useEffect(() => {
    if (!ready || !isPicker) return;
    if (lat === undefined || lng === undefined) {
      pin.current?.remove();
      pin.current = null;
      return;
    }
    if (!pin.current) {
      pin.current = new ready.ml.Marker({ color: BRAND, draggable: true })
        .setLngLat([lng, lat])
        .addTo(ready.map);
      pin.current.on("dragend", () => {
        const p = pin.current?.getLngLat();
        if (p) onPick.current?.({ lat: p.lat, lng: p.lng });
      });
    } else {
      pin.current.setLngLat([lng, lat]);
    }
  }, [ready, isPicker, lat, lng]);

  useEffect(
    () => () => {
      pin.current?.remove();
      pin.current = null;
    },
    [],
  );

  return (
    <div
      ref={box}
      className={`relative overflow-hidden rounded-3xl border border-soft ${className ?? "h-80"}`}
    />
  );
}
