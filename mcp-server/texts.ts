/**
 * What the agent reads: plain Russian sentences. Status, reason and room
 * names come from messages/ru.json — the same words as on the site.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { ROOT } from "./env";

type Dict = Record<string, unknown>;
const ru = JSON.parse(
  readFileSync(path.join(ROOT, "messages", "ru.json"), "utf8"),
) as Dict;

function word(group: string, key: string | null | undefined): string {
  if (!key) return "";
  let node: unknown = ru;
  for (const part of group.split(".")) node = (node as Dict)?.[part];
  const value = (node as Dict | undefined)?.[key];
  return typeof value === "string" ? value : key;
}

export const statusName = (s: string) => word("common.statuses", s);
export const reasonName = (r: string | null) => word("map.reasons", r);
export const zoneName = (z: string) => word("office.zones", z);
export const requestStatusName = (s: string) => word("requests.statuses", s);

export class SiteError extends Error {
  constructor(
    readonly code: string,
    readonly details: Record<string, unknown> = {},
  ) {
    super(code);
  }
}

const list = (v: unknown) =>
  Array.isArray(v) && v.length ? v.join(", ") : "—";

/** A clear message for every error code the site or this server returns. */
export function errorText(code: string, d: Record<string, unknown> = {}) {
  switch (code) {
    case "site_down":
      return `Сайт Офис-CRM не отвечает по адресу ${d.url}. Запустите его командой «pnpm dev» и повторите.`;
    case "site_timeout":
      return "Сайт Офис-CRM слишком долго не отвечает. Попробуйте ещё раз чуть позже.";
    case "site_bad_answer":
      return `Сайт вернул непонятный ответ (код ${d.status}). Проверьте, что сайт запущен без ошибок.`;
    case "unauthorized":
      return "Сайт не принял ключ. Ключ AGENT_API_TOKEN в .env.local должен быть тем же, с которым запущен сайт; после изменения ключа перезапустите «pnpm dev» и «pnpm mcp».";
    case "agent_key_not_configured":
      return "На сайте не задан ключ AGENT_API_TOKEN. Впишите его в .env.local (не короче 16 символов) и перезапустите «pnpm dev».";
    case "employee_not_found":
      return `Сотрудник «${d.query}» не найден. Есть такие сотрудники: ${list(d.known)}.`;
    case "employee_ambiguous":
      return `По запросу «${d.query}» подходят несколько сотрудников: ${list(d.matches)}. Уточните имя или фамилию.`;
    case "bad_date":
      return "Дата указана неверно. Нужен формат ГГГГ-ММ-ДД, например 2026-12-18; для периода нужны обе даты.";
    case "future_date":
      return `Дата ${d.date} ещё не наступила — опозданий пока нет.`;
    case "from_after_to":
      return "Начало периода позже его конца. Поменяйте даты местами.";
    case "too_long":
      return "Период слишком длинный: можно не больше одного года.";
    case "bad_request_number":
      return "Номер заявки указан неверно. Нужно целое число, например 1004.";
    case "request_not_found":
      return `Заявки № ${d.request} нет. Проверьте номер на странице «Заявки».`;
    case "request_done":
      return `Заявка № ${d.request} уже выполнена — назначать на неё некого.`;
    case "already_assigned":
      return d.assignee
        ? `Заявка № ${d.request} уже назначена: ${d.assignee} (статус «${requestStatusName(String(d.status))}»). Переназначить её может администратор на сайте.`
        : `Заявку № ${d.request} только что назначили. Обновите данные и проверьте.`;
    case "employee_not_in_office":
      return `${d.employee} сейчас не в офисе (статус «${statusName(String(d.status))}»${d.reason ? `, причина: ${reasonName(String(d.reason)).toLowerCase()}` : ""}). Назначить можно только того, кто в офисе.`;
    case "employee_busy":
      return `${d.employee} занят: в работе заявка № ${list(d.inProgress)}. Выберите другого сотрудника или не указывайте имя — я подберу свободного.`;
    case "no_free_employee":
      return Array.isArray(d.inOfficeBusy) && d.inOfficeBusy.length
        ? `Свободных сотрудников в офисе нет: все, кто в офисе (${list(d.inOfficeBusy)}), уже работают над заявками. Заявка № ${d.request} осталась без исполнителя.`
        : `В офисе сейчас никого нет — заявку № ${d.request} некому назначить.`;
    default:
      return `Не получилось выполнить запрос (${code}).`;
  }
}

/** Unknown failure inside a tool → a message without technical details. */
export function failureText(err: unknown) {
  if (err instanceof SiteError) return errorText(err.code, err.details);
  return "Внутренняя ошибка MCP-сервера. Посмотрите окно, где запущен «pnpm mcp».";
}
