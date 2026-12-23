/**
 * The five tools the agent sees. Each one calls the site's agent API and
 * answers in plain Russian; any failure comes back as a clear message
 * (isError: true), never as a stack trace.
 */
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { callSite, type SiteConfig } from "./site";
import {
  failureText,
  reasonName,
  requestStatusName,
  statusName,
  zoneName,
} from "./texts";

type Place =
  | {
      kind: "office";
      atOwnSeat: boolean;
      zone: { kind: string; label: string | null } | null;
      updatedAt: string | null;
    }
  | {
      kind: "city";
      lat: number | null;
      lng: number | null;
      updatedAt: string | null;
      visit: { requestNumber: number; client: string } | null;
    };

type EmployeeNow = {
  name: string;
  position: string;
  phone: string | null;
  status: "off_work" | "out_of_office" | "in_office";
  reason: string | null;
  since: string | null;
  seat: { code: string; pc: string | null } | null;
  place: Place | null;
  today: {
    checkIn: string | null;
    checkOut: string | null;
    lateMinutes: number;
  } | null;
  requests: { inProgress: number[]; assigned: number[] };
};

/** «Name», unless the name already has its own quotes. */
const quote = (s: string) => (s.includes("«") ? s : `«${s}»`);

const ok = (text: string) => ({ content: [{ type: "text" as const, text }] });
const fail = (err: unknown) => ({
  content: [{ type: "text" as const, text: failureText(err) }],
  isError: true,
});

const DATE = z
  .string()
  .regex(
    /^\d{4}-\d{2}-\d{2}$/,
    "Дата в формате ГГГГ-ММ-ДД, например 2026-12-18",
  );

function whereText(e: EmployeeNow): string {
  if (e.status === "off_work") {
    return e.today?.checkOut
      ? `ушёл в ${e.today.checkOut}`
      : "сегодня не отмечался";
  }
  const p = e.place;
  if (e.status === "in_office") {
    if (p?.kind !== "office") return "в офисе";
    if (p.atOwnSeat)
      return `на своём месте${e.seat ? ` № ${e.seat.code}` : ""}`;
    if (p.zone) return `в комнате «${p.zone.label || zoneName(p.zone.kind)}»`;
    return "в офисе (комната не определена)";
  }
  const parts = [reasonName(e.reason).toLowerCase() || "вне офиса"];
  if (p?.kind === "city") {
    if (p.visit) {
      parts[0] = `выезд по заявке № ${p.visit.requestNumber} (${quote(p.visit.client)})`;
    }
    parts.push(
      p.lat != null && p.lng != null
        ? `координаты ${p.lat.toFixed(5)}, ${p.lng.toFixed(5)} (обновлено в ${p.updatedAt})`
        : "координат пока нет",
    );
  }
  return parts.join(", ");
}

function employeeLine(e: EmployeeNow, detailed = false): string {
  const since = e.since && e.status !== "off_work" ? ` с ${e.since}` : "";
  let line = `• ${e.name} — ${statusName(e.status)}${since}: ${whereText(e)}.`;
  if (!detailed) return line;
  const extra: string[] = [`Должность: ${e.position}.`];
  if (e.phone) extra.push(`Телефон: ${e.phone}.`);
  extra.push(
    e.seat
      ? `Рабочее место № ${e.seat.code}${e.seat.pc ? ` (${e.seat.pc})` : ""}.`
      : "Рабочее место не назначено.",
  );
  if (e.today?.checkIn) {
    extra.push(
      `Сегодня пришёл в ${e.today.checkIn}${e.today.lateMinutes ? ` (опоздание ${e.today.lateMinutes} мин)` : " (вовремя)"}${e.today.checkOut ? `, ушёл в ${e.today.checkOut}` : ""}.`,
    );
  }
  const r = e.requests;
  extra.push(
    r.inProgress.length || r.assigned.length
      ? `Заявки: в работе — ${r.inProgress.join(", ") || "нет"}; ждут — ${r.assigned.join(", ") || "нет"}.`
      : "Открытых заявок нет.",
  );
  line += `\n  ${extra.join("\n  ")}`;
  return line;
}

export function createMcpServer(cfg: SiteConfig): McpServer {
  const server = new McpServer({ name: "office-crm", version: "1.0.0" });

  server.registerTool(
    "employees_now",
    {
      title: "Где сейчас сотрудники",
      description:
        "Показывает всех сотрудников: статус (в офисе / вне офиса / не на работе), где каждый находится сейчас — комната в офисе или координаты в городе и заявка, если это выезд.",
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async () => {
      try {
        const data = await callSite<{
          serverTime: string;
          employees: EmployeeNow[];
        }>(cfg, "/api/agent/employees");
        const count = (s: EmployeeNow["status"]) =>
          data.employees.filter((e) => e.status === s).length;
        const order = { in_office: 0, out_of_office: 1, off_work: 2 };
        const lines = [...data.employees]
          .sort((a, b) => order[a.status] - order[b.status])
          .map((e) => employeeLine(e));
        return ok(
          `Сейчас ${data.serverTime} (Ташкент). В офисе — ${count("in_office")}, вне офиса — ${count("out_of_office")}, не на работе — ${count("off_work")}.\n${lines.join("\n")}`,
        );
      } catch (err) {
        return fail(err);
      }
    },
  );

  server.registerTool(
    "find_employee",
    {
      title: "Найти сотрудника",
      description:
        "Ищет сотрудника по имени или фамилии (можно часть, кириллицей или латиницей: «Азиз», «rahimov»). Показывает статус, где он сейчас, место, телефон, приход сегодня и его заявки.",
      inputSchema: {
        name: z
          .string()
          .trim()
          .min(2, "Укажите хотя бы две буквы имени")
          .describe("Имя, фамилия или их начало"),
      },
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async ({ name }) => {
      try {
        const data = await callSite<{ employees: EmployeeNow[] }>(
          cfg,
          `/api/agent/employees?q=${encodeURIComponent(name)}`,
        );
        const head =
          data.employees.length === 1
            ? "Найден сотрудник:"
            : `Найдено сотрудников: ${data.employees.length}.`;
        return ok(
          `${head}\n${data.employees.map((e) => employeeLine(e, true)).join("\n")}`,
        );
      } catch (err) {
        return fail(err);
      }
    },
  );

  server.registerTool(
    "late_today",
    {
      title: "Кто опоздал",
      description:
        "Кто опоздал сегодня (или в указанную дату) и на сколько минут; также кто пришёл вовремя и кто не отметился. Опоздание — приход позже начала дня с допуском (по умолчанию 09:00 + 5 минут).",
      inputSchema: {
        date: DATE.optional().describe(
          "Дата ГГГГ-ММ-ДД; если не указана — сегодня",
        ),
      },
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async ({ date }) => {
      try {
        const d = await callSite<{
          date: string;
          workingDay: boolean;
          workdayStart: string;
          graceMinutes: number;
          late: { name: string; checkIn: string; lateMinutes: number }[];
          onTime: string[];
          notCheckedIn: string[];
        }>(cfg, `/api/agent/late${date ? `?date=${date}` : ""}`);
        const lines = [
          `Дата: ${d.date}. Начало дня ${d.workdayStart}, допуск ${d.graceMinutes} мин.`,
        ];
        if (!d.workingDay) {
          lines.push("Это выходной день — опоздания не считаются.");
        }
        lines.push(
          d.late.length
            ? `Опоздали (${d.late.length}):\n${d.late.map((l) => `• ${l.name} — пришёл в ${l.checkIn}, опоздание ${l.lateMinutes} мин`).join("\n")}`
            : "Опоздавших нет.",
        );
        if (d.onTime.length)
          lines.push(`Пришли вовремя: ${d.onTime.join(", ")}.`);
        if (d.notCheckedIn.length)
          lines.push(`Не отметили приход: ${d.notCheckedIn.join(", ")}.`);
        return ok(lines.join("\n"));
      } catch (err) {
        return fail(err);
      }
    },
  );

  server.registerTool(
    "attendance_summary",
    {
      title: "Приход и уход за период",
      description:
        "Сводка за период: по каждому сотруднику — дней на работе, опозданий, часов в офисе и вне офиса; затем по дням — время прихода и ухода, опоздание, часы. Можно ограничить одним сотрудником.",
      inputSchema: {
        from: DATE.describe("Начало периода ГГГГ-ММ-ДД"),
        to: DATE.describe("Конец периода ГГГГ-ММ-ДД (включительно)"),
        employee: z
          .string()
          .trim()
          .min(2)
          .optional()
          .describe("Имя сотрудника, если нужен только он"),
      },
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async ({ from, to, employee }) => {
      try {
        const q = new URLSearchParams({ from, to });
        if (employee) q.set("employee", employee);
        const d = await callSite<{
          from: string;
          to: string;
          summary: {
            name: string;
            daysWorked: number;
            lateCount: number;
            lateMinutes: number;
            inOffice: string;
            outOfOffice: string;
          }[];
          days: {
            date: string;
            name: string;
            checkIn: string | null;
            checkOut: string | null;
            lateMinutes: number;
            inOffice: string;
            outOfOffice: string;
          }[];
          daysTotal: number;
          daysTruncated: boolean;
        }>(cfg, `/api/agent/attendance?${q}`);
        const lines = [
          `Период ${d.from} — ${d.to}. Часы в формате ч:мм.`,
          "",
          "Сводка:",
          ...d.summary.map(
            (s) =>
              `• ${s.name}: дней на работе ${s.daysWorked}, опозданий ${s.lateCount}${s.lateMinutes ? ` (всего ${s.lateMinutes} мин)` : ""}, в офисе ${s.inOffice}, вне офиса ${s.outOfOffice}`,
          ),
          "",
        ];
        if (d.days.length === 0) {
          lines.push("За этот период отметок прихода нет.");
        } else {
          lines.push(
            "По дням (дата | сотрудник | приход | уход | опоздание, мин | в офисе | вне офиса):",
            ...d.days.map(
              (r) =>
                `${r.date} | ${r.name} | ${r.checkIn ?? "—"} | ${r.checkOut ?? "ещё на работе"} | ${r.lateMinutes} | ${r.inOffice} | ${r.outOfOffice}`,
            ),
          );
          if (d.daysTruncated) {
            lines.push(
              `Показаны первые ${d.days.length} из ${d.daysTotal} строк — сократите период или укажите сотрудника.`,
            );
          }
        }
        return ok(lines.join("\n"));
      } catch (err) {
        return fail(err);
      }
    },
  );

  server.registerTool(
    "assign_request",
    {
      title: "Назначить заявку свободному сотруднику",
      description:
        "Назначает заявку без исполнителя сотруднику, который сейчас в офисе и не занят другой заявкой (нет заявок «В работе»). Если имя не указано — выбирается свободный сотрудник с наименьшим числом ждущих заявок. Это единственное действие, которое меняет данные.",
      inputSchema: {
        request: z
          .number()
          .int()
          .positive()
          .describe("Номер заявки, например 1004"),
        employee: z
          .string()
          .trim()
          .min(2)
          .optional()
          .describe("Кому назначить (имя); если не указано — подберу сам"),
      },
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: false,
        openWorldHint: false,
      },
    },
    async ({ request, employee }) => {
      try {
        const d = await callSite<{
          request: {
            number: number;
            client: string;
            address: string;
            description: string;
            dueDate: string | null;
            status: string;
          };
          employee: string;
          waitingRequestsBefore: number;
        }>(cfg, "/api/agent/requests/assign", {
          method: "POST",
          body: { request, employee },
        });
        const r = d.request;
        return ok(
          [
            `Готово: заявка № ${r.number} назначена — ${d.employee}.`,
            `Клиент: ${r.client}, адрес: ${r.address}.`,
            `Что сделать: ${r.description}`,
            r.dueDate ? `Срок: ${r.dueDate}.` : "Срок не указан.",
            `Статус заявки теперь «${requestStatusName(r.status)}».`,
            employee
              ? ""
              : `Выбран свободный сотрудник в офисе с наименьшей нагрузкой (до этого ждущих заявок: ${d.waitingRequestsBefore}).`,
          ]
            .filter(Boolean)
            .join("\n"),
        );
      } catch (err) {
        return fail(err);
      }
    },
  );

  return server;
}
