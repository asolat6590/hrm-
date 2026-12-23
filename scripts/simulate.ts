/**
 * Movement simulator. Acts like a set of real sensors: every 3 seconds it
 * sends positions to the shared intake POST /api/positions.
 *  - "В офисе": walk around the office plan — desk, kitchen, meeting room…
 *  - "Вне офиса": drive to the client of their request, or walk around.
 *
 *   pnpm sim          switch on / off (toggle)
 *   pnpm sim on       switch on (runs in the background)
 *   pnpm sim off      switch off
 *   pnpm sim status   is it running?
 *
 * The site (pnpm dev) must be running. Log: data/sim.log.
 */
import { spawn } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  openSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { and, desc, eq, inArray, ne } from "drizzle-orm";
import { db, schema } from "@/db";
import type { ZoneKind } from "@/db/schema";
import { GENERATED_PLAN } from "@/lib/office-layout";
import type { PositionReport } from "@/lib/positions-schema";
import {
  type IndoorWalker,
  type LatLng,
  newIndoorWalker,
  newOutdoorWalker,
  type OutdoorWalker,
  pointInRect,
  type Rect,
  SPEEDUP,
  stepIndoor,
  stepOutdoor,
  TICK_MS,
} from "@/lib/simulation";

const DATA = join(process.cwd(), "data");
const PID_FILE = join(DATA, "sim.pid");
const LOG_FILE = join(DATA, "sim.log");
const SERVER = (
  process.env.SIM_SERVER_URL ||
  process.env.BETTER_AUTH_URL ||
  "http://localhost:3000"
).replace(/\/$/, "");
const TOKEN = process.env.POSITIONS_API_TOKEN ?? "";

/* ───────────── on / off ───────────── */

function runningPid(): number | null {
  if (!existsSync(PID_FILE)) return null;
  const pid = Number(readFileSync(PID_FILE, "utf8"));
  try {
    process.kill(pid, 0); // throws if there is no such process
    return pid;
  } catch {
    rmSync(PID_FILE, { force: true });
    return null;
  }
}

function start() {
  const pid = runningPid();
  if (pid) return console.log(`Имитация уже работает (pid ${pid}).`);
  if (TOKEN.length < 16) {
    console.error("Нет POSITIONS_API_TOKEN в .env.local — см. .env.example.");
    process.exit(1);
  }
  mkdirSync(DATA, { recursive: true });
  const log = openSync(LOG_FILE, "a");
  // Same node + tsx loader + --env-file as this process, in the background.
  const child = spawn(
    process.execPath,
    [...process.execArgv, process.argv[1], "run"],
    {
      detached: true,
      stdio: ["ignore", log, log],
      windowsHide: true,
      cwd: process.cwd(),
      env: process.env,
    },
  );
  child.unref();
  writeFileSync(PID_FILE, String(child.pid));
  console.log(
    `Имитация включена (pid ${child.pid}). Отправляет позиции в ${SERVER}/api/positions каждые 3 с.`,
  );
  console.log("Выключить: pnpm sim off   ·   журнал: data/sim.log");
}

function stop() {
  const pid = runningPid();
  if (!pid) return console.log("Имитация не запущена.");
  try {
    process.kill(pid);
  } catch {}
  rmSync(PID_FILE, { force: true });
  console.log("Имитация выключена.");
}

/* ───────────── the loop ───────────── */

const indoor = new Map<string, IndoorWalker>();
const outdoor = new Map<string, OutdoorWalker>();
const lastStatus = new Map<string, string>();
const rand = Math.random;

async function loadWorld() {
  const [people, seats, zones, plan, settings, current] = await Promise.all([
    db
      .select({
        id: schema.employees.id,
        name: schema.employees.fullName,
        status: schema.employees.status,
        reason: schema.employees.statusReason,
        changedAt: schema.employees.statusChangedAt,
      })
      .from(schema.employees)
      .where(
        and(
          eq(schema.employees.isActive, true),
          ne(schema.employees.status, "off_work"),
          // A real phone reports this person — never simulate them.
          eq(schema.employees.phoneTracking, false),
        ),
      ),
    db.select().from(schema.workplaces),
    db.select().from(schema.officeZones),
    db.query.officePlan.findFirst(),
    db.query.settings.findFirst(),
    db.select().from(schema.employeePositions),
  ]);
  const visiting = people
    .filter((p) => p.status === "out_of_office")
    .map((p) => p.id);
  const targets = new Map<string, LatLng>();
  if (visiting.length > 0) {
    const rows = await db
      .select({
        employeeId: schema.attendanceEvents.employeeId,
        reason: schema.attendanceEvents.reason,
        lat: schema.clients.lat,
        lng: schema.clients.lng,
      })
      .from(schema.attendanceEvents)
      .leftJoin(
        schema.requests,
        eq(schema.requests.id, schema.attendanceEvents.requestId),
      )
      .leftJoin(schema.clients, eq(schema.clients.id, schema.requests.clientId))
      .where(
        and(
          inArray(schema.attendanceEvents.employeeId, visiting),
          eq(schema.attendanceEvents.type, "check_out"),
        ),
      )
      .orderBy(desc(schema.attendanceEvents.occurredAt));
    const seen = new Set<string>();
    for (const r of rows) {
      if (seen.has(r.employeeId)) continue;
      seen.add(r.employeeId);
      if (r.reason === "client_visit" && r.lat != null && r.lng != null) {
        targets.set(r.employeeId, { lat: r.lat, lng: r.lng });
      }
    }
  }
  const size = plan ?? GENERATED_PLAN;
  return {
    people,
    seatOf: new Map(
      seats
        .filter((s) => s.employeeId)
        .map((s) => [s.employeeId as string, { x: s.x, y: s.y }]),
    ),
    zones: zones.map((z) => ({
      kind: z.kind as ZoneKind,
      x: z.x,
      y: z.y,
      w: z.w,
      h: z.h,
    })) as Rect[],
    aspect: size.height / size.width,
    office: {
      lat: settings?.officeLat ?? 41.3111,
      lng: settings?.officeLng ?? 69.2797,
    },
    current: new Map(current.map((c) => [c.employeeId, c])),
    targets,
  };
}

async function tick() {
  const w = await loadWorld();
  const reports: PositionReport[] = [];
  const alive = new Set(w.people.map((p) => p.id));
  for (const id of [...indoor.keys()]) if (!alive.has(id)) indoor.delete(id);
  for (const id of [...outdoor.keys()]) if (!alive.has(id)) outdoor.delete(id);

  for (const p of w.people) {
    // Status changed → start fresh (came in through reception / left the office).
    if (lastStatus.get(p.id) !== p.status) {
      indoor.delete(p.id);
      outdoor.delete(p.id);
      lastStatus.set(p.id, p.status);
    }
    const prev = w.current.get(p.id);

    if (p.status === "in_office") {
      let walker = indoor.get(p.id);
      if (!walker) {
        const seat = w.seatOf.get(p.id);
        const reception = w.zones.find((z) => z.kind === "reception");
        const justCame = Date.now() - p.changedAt.getTime() < 60_000;
        const start =
          prev?.kind === "indoor" && prev.x != null && prev.y != null
            ? { x: prev.x, y: prev.y }
            : justCame && reception
              ? pointInRect(reception, rand)
              : (seat ?? { x: 0.5, y: 0.5 });
        walker = newIndoorWalker(start);
      }
      walker = stepIndoor(walker, {
        seat: w.seatOf.get(p.id) ?? null,
        zones: w.zones,
        aspect: w.aspect,
        rand,
      });
      indoor.set(p.id, walker);
      reports.push({
        employeeId: p.id,
        kind: "indoor",
        x: walker.pos.x,
        y: walker.pos.y,
      });
    } else {
      let walker = outdoor.get(p.id);
      if (!walker) {
        const start =
          prev?.kind === "outdoor" && prev.lat != null && prev.lng != null
            ? { lat: prev.lat, lng: prev.lng }
            : w.office;
        walker = newOutdoorWalker(start, rand);
      }
      walker = stepOutdoor(walker, {
        target: w.targets.get(p.id) ?? null,
        rand,
      });
      outdoor.set(p.id, walker);
      reports.push({
        employeeId: p.id,
        kind: "outdoor",
        lat: walker.pos.lat,
        lng: walker.pos.lng,
        accuracy: 8 + Math.round(rand() * 12),
      });
    }
  }

  if (reports.length === 0) return log("никого нет на работе — жду");
  const res = await fetch(`${SERVER}/api/positions`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${TOKEN}`,
    },
    body: JSON.stringify({ source: "simulator", positions: reports }),
  });
  if (!res.ok) return log(`сервер ответил ${res.status}`);
  const body = (await res.json()) as {
    accepted: number;
    rejected: { reason: string }[];
  };
  const inside = reports.filter((r) => r.kind === "indoor").length;
  log(
    `в офисе ${inside}, вне офиса ${reports.length - inside} → принято ${body.accepted}` +
      (body.rejected.length
        ? `, отклонено ${body.rejected.length} (${body.rejected.map((r) => r.reason).join(", ")})`
        : ""),
  );
}

let lastLine = "";
let lastAt = 0;
function log(line: string) {
  // Keep the log short: repeat the same line at most once a minute.
  if (line === lastLine && Date.now() - lastAt < 60_000) return;
  lastLine = line;
  lastAt = Date.now();
  console.log(
    `${new Date().toLocaleTimeString("ru-RU", { timeZone: "Asia/Tashkent" })}  ${line}`,
  );
}

async function run() {
  log(
    `старт: ${SERVER}/api/positions, шаг ${TICK_MS / 1000} с, ускорение на улице ×${SPEEDUP}`,
  );
  const stopIfSwitchedOff = () => {
    if (
      existsSync(PID_FILE) &&
      Number(readFileSync(PID_FILE, "utf8")) === process.pid
    )
      return;
    log("выключено");
    process.exit(0);
  };
  for (;;) {
    stopIfSwitchedOff();
    const started = Date.now();
    try {
      await tick();
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      log(
        `ошибка: ${msg.includes("fetch failed") ? `сайт ${SERVER} не отвечает — запущен ли pnpm dev?` : msg}`,
      );
    }
    await new Promise((r) =>
      setTimeout(r, Math.max(0, TICK_MS - (Date.now() - started))),
    );
  }
}

const command = process.argv[2] ?? "toggle";
if (command === "run") run();
else {
  if (command === "on") start();
  else if (command === "off") stop();
  else if (command === "status") {
    const pid = runningPid();
    console.log(
      pid ? `Имитация работает (pid ${pid}).` : "Имитация выключена.",
    );
  } else if (command === "toggle") {
    if (runningPid()) stop();
    else start();
  } else {
    console.log("pnpm sim [on|off|status]");
  }
  process.exit(0);
}
