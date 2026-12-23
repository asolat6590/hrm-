/**
 * Fills the database with FICTIONAL data: 1 admin, 6 employees
 * (one is followed by phone), a random office
 * plan (11 seats with PCs + zones, no picture),
 * 5 clients in Tashkent and 5 requests.
 * Passwords are read from .env.local (SEED_ADMIN_PASSWORD, SEED_EMPLOYEE_PASSWORD)
 * and stored only as hashes. Running it again wipes and recreates this data.
 *
 *   pnpm db:seed
 */
import { readdir, rm } from "node:fs/promises";
import { join } from "node:path";
import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import type { RequestStatus, Settings } from "@/db/schema";
import { TRACKED_EMPLOYEE } from "@/db/tracked-employee";
import { createAccount } from "@/lib/accounts";
import { calcLateness, isWorkingDay, tashkentTime } from "@/lib/attendance";
import { addDaysISO, todayISO } from "@/lib/dates";
import { generateOfficeLayout, rng } from "@/lib/office-layout";
import { summarizeDay } from "@/lib/work-day";

const adminPassword = process.env.SEED_ADMIN_PASSWORD ?? "";
const employeePassword = process.env.SEED_EMPLOYEE_PASSWORD ?? "";
if (!adminPassword || !employeePassword) {
  console.error(
    "Set SEED_ADMIN_PASSWORD and SEED_EMPLOYEE_PASSWORD in .env.local (see .env.example).",
  );
  process.exit(1);
}

// All people below are fictional.
const PEOPLE = [
  {
    username: "admin",
    fullName: "Дилноза Хамидова",
    position: "Руководитель студии",
    role: "admin" as const,
    workplace: "11",
  },
  {
    username: "aziz",
    fullName: "Азиз Рахимов",
    position: "Frontend-разработчик",
    role: "employee" as const,
    workplace: "01",
  },
  {
    username: "timur",
    fullName: "Тимур Алиев",
    position: "Backend-разработчик",
    role: "employee" as const,
    workplace: "02",
  },
  {
    username: "nilufar",
    fullName: "Нилуфар Юсупова",
    position: "UI/UX-дизайнер",
    role: "employee" as const,
    workplace: "05",
  },
  {
    username: "kamila",
    fullName: "Камила Насырова",
    position: "Менеджер проектов",
    role: "employee" as const,
    workplace: "03",
  },
  {
    username: "sherzod",
    fullName: "Шерзод Ташматов",
    position: "SEO-специалист",
    role: "employee" as const,
    workplace: "04",
  },
  TRACKED_EMPLOYEE,
];

// Fictional companies and phone numbers; points are inside Tashkent districts.
const CLIENTS = [
  {
    key: "bakery",
    name: "Пекарня «Тандыр Хаус»",
    phone: "+998 90 100-00-01",
    address: "Юнусабадский р-н, 4-й квартал, д. 12",
    lat: 41.364,
    lng: 69.287,
  },
  {
    key: "dental",
    name: "Стоматология «Белая улыбка»",
    phone: "+998 90 100-00-02",
    address: "Чиланзарский р-н, 9-й квартал, д. 3",
    lat: 41.285,
    lng: 69.204,
  },
  {
    key: "school",
    name: "Учебный центр «Bilim Plus»",
    phone: "+998 90 100-00-03",
    address: "Мирзо-Улугбекский р-н, ул. Тестовая, 45",
    lat: 41.326,
    lng: 69.335,
  },
  {
    key: "auto",
    name: "Автосервис «Мотор-Т»",
    phone: "+998 90 100-00-04",
    address: "Яккасарайский р-н, ул. Примерная, 7",
    lat: 41.29,
    lng: 69.265,
  },
  {
    key: "hotel",
    name: "Гостиница «Silk Road Inn»",
    phone: "+998 90 100-00-05",
    address: "Шайхантахурский р-н, ул. Демо, 18",
    lat: 41.327,
    lng: 69.242,
  },
];

const today = todayISO();
const REQUESTS: {
  client: string;
  description: string;
  status: RequestStatus;
  assignee: string | null;
  due: string | null;
}[] = [
  {
    client: "bakery",
    description: "Сделать сайт-визитку с меню и онлайн-заказом выпечки.",
    status: "new",
    assignee: null,
    due: addDaysISO(today, 14),
  },
  {
    client: "dental",
    description: "Обновить дизайн главной страницы и добавить запись к врачу.",
    status: "assigned",
    assignee: "nilufar",
    due: addDaysISO(today, 7),
  },
  {
    client: "school",
    description: "Настроить SEO: мета-теги, карта сайта, скорость загрузки.",
    status: "in_progress",
    assignee: "sherzod",
    due: addDaysISO(today, 3),
  },
  {
    client: "auto",
    description: "Не работает форма обратной связи — срочно починить.",
    status: "in_progress",
    assignee: "timur",
    due: addDaysISO(today, -1),
  },
  {
    client: "hotel",
    description:
      "Добавить переключатель языков RU / UZ / EN на сайт гостиницы.",
    status: "done",
    assignee: "aziz",
    due: addDaysISO(today, -5),
  },
];

/**
 * Settings are kept between seeds (only created if missing). Demo day:
 * aziz, nilufar, kamila and sherzod are checked in (kamila is late on a working
 * day); then sherzod left for request 1003 and kamila went to lunch, so the
 * simulator has people both in and out of the office. timur is not checked in.
 * Times in the future are skipped (if the seed runs early in the morning).
 */
async function seedAttendance(
  ids: Map<string, string>,
  requestIds: Map<number, string>,
) {
  await db.insert(schema.settings).values({ id: 1 }).onConflictDoNothing();
  const rules = (await db.query.settings.findFirst()) as Settings;
  const today = todayISO();
  const now = Date.now();
  const DEMO: {
    username: string;
    time: string;
    out?: { reason: "lunch" | "client_visit"; request?: number };
  }[] = [
    { username: "aziz", time: "08:52" },
    { username: "nilufar", time: "09:03" },
    {
      username: "sherzod",
      time: "08:58",
      out: { reason: "client_visit", request: 1003 },
    },
    { username: "kamila", time: "09:17", out: { reason: "lunch" } },
  ];
  let count = 0;
  for (const d of DEMO) {
    const at = tashkentTime(today, d.time);
    const employeeId = ids.get(d.username);
    if (!employeeId || at.getTime() > now) continue;
    const late = calcLateness(at, rules);
    await db.insert(schema.attendanceEvents).values({
      employeeId,
      type: "check_in",
      occurredAt: at,
    });
    await db.insert(schema.workDays).values({
      employeeId,
      date: today,
      firstCheckIn: at,
      isLate: late.isLate,
      lateMinutes: late.lateMinutes,
    });
    let status: "in_office" | "out_of_office" = "in_office";
    let reason: "lunch" | "client_visit" | null = null;
    let changedAt = at;
    const leftAt = new Date(now - 2 * 60_000);
    if (d.out && leftAt.getTime() > at.getTime() + 10 * 60_000) {
      await db.insert(schema.attendanceEvents).values({
        employeeId,
        type: "check_out",
        reason: d.out.reason,
        requestId: d.out.request
          ? (requestIds.get(d.out.request) ?? null)
          : null,
        occurredAt: leftAt,
      });
      status = "out_of_office";
      reason = d.out.reason;
      changedAt = leftAt;
    }
    await db
      .update(schema.employees)
      .set({ status, statusReason: reason, statusChangedAt: changedAt })
      .where(eq(schema.employees.id, employeeId));
    count++;
  }
  console.log(
    `  attendance: ${count} checked in today${isWorkingDay(today, rules) ? "" : " (day off — no lateness)"}`,
  );
}

const hhmm = (minutes: number) =>
  `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;

/**
 * Two past weeks of attendance for the report (fictional, fixed random seed):
 * arrivals 08:40–09:20, lunch most days, sometimes a client visit, leave
 * 17:45–18:30. The most recent working day of aziz is the reference example:
 * in 09:12, lunch 13:00–14:00, leave 18:00 → late 12 min, 7 h 48 min in the
 * office, 1 h out.
 */
async function seedHistory(
  ids: Map<string, string>,
  requestIds: Map<number, string>,
) {
  await db.insert(schema.settings).values({ id: 1 }).onConflictDoNothing();
  const rules = (await db.query.settings.findFirst()) as Settings;
  const rand = rng(2026);
  const people = ["aziz", "timur", "nilufar", "kamila", "sherzod"];
  const visits: Record<string, number> = {
    nilufar: 1002,
    sherzod: 1003,
    timur: 1004,
    aziz: 1005,
  };
  const today = todayISO();
  const days: string[] = [];
  for (let i = 14; i >= 1; i--) {
    const d = addDaysISO(today, -i);
    if (isWorkingDay(d, rules)) days.push(d);
  }
  const lastDay = days[days.length - 1];
  let count = 0;

  for (const date of days) {
    for (const username of people) {
      const employeeId = ids.get(username);
      if (!employeeId) continue;
      type Ev = typeof schema.attendanceEvents.$inferInsert;
      const ev: Ev[] = [];
      const add = (
        type: "check_in" | "check_out",
        min: number,
        reason: Ev["reason"] = null,
        requestId: string | null = null,
      ) =>
        ev.push({
          employeeId,
          type,
          reason,
          requestId,
          occurredAt: tashkentTime(date, hhmm(min)),
        });

      if (username === "aziz" && date === lastDay) {
        add("check_in", 9 * 60 + 12);
        add("check_out", 13 * 60, "lunch");
        add("check_in", 14 * 60);
        add("check_out", 18 * 60, "end_of_day");
      } else {
        if (rand() < 0.07) continue; // day off / sick
        add("check_in", 8 * 60 + 40 + Math.floor(rand() * 40));
        if (rand() < 0.9) {
          const out = 12 * 60 + 30 + Math.floor(rand() * 60);
          add("check_out", out, "lunch");
          add("check_in", out + 40 + Math.floor(rand() * 30));
        }
        const request = visits[username];
        if (request && rand() < 0.3) {
          const out = 15 * 60 + Math.floor(rand() * 45);
          add(
            "check_out",
            out,
            "client_visit",
            requestIds.get(request) ?? null,
          );
          add("check_in", out + 60 + Math.floor(rand() * 60));
        }
        add("check_out", 17 * 60 + 45 + Math.floor(rand() * 45), "end_of_day");
      }

      await db.insert(schema.attendanceEvents).values(ev);
      const s = summarizeDay(
        ev.map((e) => ({
          type: e.type,
          reason: e.reason ?? null,
          occurredAt: e.occurredAt,
        })),
        rules,
      );
      await db.insert(schema.workDays).values({
        employeeId,
        date,
        firstCheckIn: s.firstCheckIn as Date,
        lastCheckOut: s.lastCheckOut,
        isLate: s.isLate,
        lateMinutes: s.lateMinutes,
      });
      count++;
    }
  }
  console.log(
    `  history: ${count} work days (${days[0]} … ${lastDay}); example day: aziz ${lastDay}`,
  );
}

async function removeUploadedPlans() {
  const dir = join(process.cwd(), "data", "uploads");
  const files = await readdir(dir).catch(() => [] as string[]);
  for (const f of files)
    if (/^plan-/.test(f)) await rm(join(dir, f), { force: true });
}

async function main() {
  console.log("Clearing old data…");
  await db.delete(schema.employeePositions);
  await db.delete(schema.locationPoints);
  await db.delete(schema.attendanceEvents);
  await db.delete(schema.workDays);
  await db.delete(schema.requests);
  await db.delete(schema.clients);
  await db.delete(schema.workplaces);
  await db.delete(schema.officeZones);
  await db.delete(schema.officePlan);
  await removeUploadedPlans();
  await db.delete(schema.employees);
  await db.delete(schema.session);
  await db.delete(schema.account);
  await db.delete(schema.user);

  // Fixed seed → the same "random" plan every time the seed runs.
  const layout = generateOfficeLayout(2026);
  await db.insert(schema.officeZones).values(layout.zones);
  await db.insert(schema.workplaces).values(layout.seats);
  console.log(
    `  plan: ${layout.seats.length} seats, ${layout.zones.length} zones`,
  );

  const employeeIds = new Map<string, string>();
  for (const p of PEOPLE) {
    const u = await createAccount({
      username: p.username,
      name: p.fullName,
      password: p.role === "admin" ? adminPassword : employeePassword,
    });
    const [emp] = await db
      .insert(schema.employees)
      .values({
        userId: u.id,
        fullName: p.fullName,
        position: p.position,
        role: p.role,
        phoneTracking: "phoneTracking" in p,
      })
      .returning();
    employeeIds.set(p.username, emp.id);
    await db
      .update(schema.workplaces)
      .set({ employeeId: emp.id })
      .where(eq(schema.workplaces.code, p.workplace));
    console.log(`  ${p.role.padEnd(8)} ${p.username.padEnd(8)} ${p.fullName}`);
  }

  const clientIds = new Map<string, string>();
  for (const { key, ...c } of CLIENTS) {
    const [row] = await db.insert(schema.clients).values(c).returning();
    clientIds.set(key, row.id);
  }
  console.log(`  ${CLIENTS.length} clients`);

  const adminId = employeeIds.get("admin");
  const inserted = await db
    .insert(schema.requests)
    .values(
      REQUESTS.map((r, i) => ({
        number: 1001 + i,
        clientId: clientIds.get(r.client) as string,
        description: r.description,
        status: r.status,
        assigneeId: r.assignee ? (employeeIds.get(r.assignee) ?? null) : null,
        dueDate: r.due,
        createdBy: adminId,
        closedAt: r.status === "done" ? new Date() : null,
      })),
    )
    .returning({ id: schema.requests.id, number: schema.requests.number });
  console.log(`  ${REQUESTS.length} requests`);

  await seedHistory(
    employeeIds,
    new Map(inserted.map((r) => [r.number, r.id])),
  );
  await seedAttendance(
    employeeIds,
    new Map(inserted.map((r) => [r.number, r.id])),
  );

  console.log(
    "Done. Passwords: SEED_ADMIN_PASSWORD (admin) and SEED_EMPLOYEE_PASSWORD (others) in .env.local.",
  );
}

main().then(
  () => process.exit(0),
  (err) => {
    console.error(err);
    process.exit(1);
  },
);
