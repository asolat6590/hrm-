import "server-only";
import { spawn } from "node:child_process";
import { existsSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";

/**
 * Switch the movement simulator (scripts/simulate.ts) on and off from the
 * site. Uses the same PID file as `pnpm sim`, so the button and the command
 * always agree about whether it is running.
 */

const ROOT = process.cwd();
const PID_FILE = join(ROOT, "data", "sim.pid");
const TSX_CLI = join(ROOT, "node_modules", "tsx", "dist", "cli.mjs");
const SCRIPT = join(ROOT, "scripts", "simulate.ts");

export type SimulatorError = "no_token" | "start_failed";

export function simulatorPid(): number | null {
  if (!existsSync(PID_FILE)) return null;
  const pid = Number(readFileSync(PID_FILE, "utf8"));
  if (!Number.isInteger(pid) || pid <= 0) return null;
  try {
    process.kill(pid, 0); // throws if the process is gone
    return pid;
  } catch {
    return null;
  }
}

export function isSimulatorRunning() {
  return simulatorPid() !== null;
}

/** Runs `simulate.ts on`, which starts the background loop and exits. */
export async function startSimulator(): Promise<
  { ok: true } | { ok: false; error: SimulatorError }
> {
  if (isSimulatorRunning()) return { ok: true };
  if ((process.env.POSITIONS_API_TOKEN ?? "").length < 16) {
    return { ok: false, error: "no_token" };
  }
  const envFile = join(ROOT, ".env.local");
  const args = [
    TSX_CLI,
    ...(existsSync(envFile) ? [`--env-file=${envFile}`] : []),
    SCRIPT,
    "on",
  ];
  const exited = await new Promise<boolean>((resolve) => {
    const child = spawn(process.execPath, args, {
      cwd: ROOT,
      env: process.env,
      stdio: "ignore",
      windowsHide: true,
    });
    const timer = setTimeout(() => resolve(false), 20_000);
    child.on("error", () => {
      clearTimeout(timer);
      resolve(false);
    });
    child.on("exit", (code) => {
      clearTimeout(timer);
      resolve(code === 0);
    });
  });
  return exited && isSimulatorRunning()
    ? { ok: true }
    : { ok: false, error: "start_failed" };
}

export function stopSimulator() {
  const pid = simulatorPid();
  if (pid) {
    try {
      process.kill(pid);
    } catch {}
  }
  // The loop also stops by itself once the PID file is gone.
  rmSync(PID_FILE, { force: true });
}
