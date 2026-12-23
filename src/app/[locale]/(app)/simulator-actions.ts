"use server";

import { getCurrent } from "@/lib/session";
import {
  isSimulatorRunning,
  type SimulatorError,
  startSimulator,
  stopSimulator,
} from "@/lib/simulator-control";

type Result =
  | { ok: true; running: boolean }
  | { ok: false; error: SimulatorError | "forbidden" };

async function isAdmin() {
  const current = await getCurrent();
  return current?.employee.role === "admin";
}

/** Admin only: is the movement simulator running? */
export async function simulatorStatus(): Promise<Result> {
  if (!(await isAdmin())) return { ok: false, error: "forbidden" };
  return { ok: true, running: isSimulatorRunning() };
}

/** Admin only: switch the simulator on or off. */
export async function setSimulator(on: boolean): Promise<Result> {
  if (!(await isAdmin())) return { ok: false, error: "forbidden" };
  if (on) {
    const res = await startSimulator();
    if (!res.ok) return res;
  } else {
    stopSimulator();
  }
  return { ok: true, running: isSimulatorRunning() };
}
