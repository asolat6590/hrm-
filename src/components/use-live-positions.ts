"use client";

import { useQuery } from "@tanstack/react-query";
import type { LivePosition, TrackedPerson } from "@/lib/positions-schema";

/** Current positions from the shared intake, refreshed every 3 seconds. */
export function useLivePositions() {
  return useQuery({
    queryKey: ["positions"],
    queryFn: async (): Promise<{
      positions: LivePosition[];
      serverTime: string;
    }> => {
      const res = await fetch("/api/positions", { cache: "no-store" });
      if (!res.ok) throw new Error(String(res.status));
      return res.json();
    },
    refetchInterval: 3000,
    refetchIntervalInBackground: false,
  });
}

/** People followed by phone and their path today (admin only). */
export function useTracked() {
  return useQuery({
    queryKey: ["tracked"],
    queryFn: async (): Promise<{
      people: TrackedPerson[];
      serverTime: string;
    }> => {
      const res = await fetch("/api/positions/tracked", { cache: "no-store" });
      if (!res.ok) throw new Error(String(res.status));
      return res.json();
    },
    refetchInterval: 3000,
  });
}

/** Seconds since a position was recorded (by server clock). */
export function ageSeconds(recordedAt: string, serverTime?: string) {
  const now = serverTime ? Date.parse(serverTime) : Date.now();
  return Math.max(0, Math.round((now - Date.parse(recordedAt)) / 1000));
}
