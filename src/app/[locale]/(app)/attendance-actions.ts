"use server";

import { revalidatePath } from "next/cache";
import {
  type AttendanceError,
  recordCheckIn,
  recordFinishWork,
} from "@/lib/attendance-server";
import { getCurrent } from "@/lib/session";

type Result =
  { ok: true } | { ok: false; error: AttendanceError | "forbidden" };

/** "Я пришёл". The time is taken on the server, never from the browser. */
export async function checkIn(): Promise<Result> {
  const current = await getCurrent();
  if (!current) return { ok: false, error: "forbidden" };
  try {
    const res = await recordCheckIn(current.employee);
    if (!res.ok) return res;
    revalidatePath("/", "layout");
    return { ok: true };
  } catch {
    return { ok: false, error: "unknown" };
  }
}

/** "Закончить работу". */
export async function finishWork(): Promise<Result> {
  const current = await getCurrent();
  if (!current) return { ok: false, error: "forbidden" };
  try {
    const res = await recordFinishWork(current.employee);
    if (!res.ok) return res;
    revalidatePath("/", "layout");
    return { ok: true };
  } catch {
    return { ok: false, error: "unknown" };
  }
}
