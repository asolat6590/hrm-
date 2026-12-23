# Офис-CRM

Сайт офиса веб-студии. Документы: [PRD.md](PRD.md), [SPEC.md](SPEC.md), правила для Claude — [CLAUDE.md](CLAUDE.md).

## Запуск

Нужен Node.js 22 или новее (на 20 работает, но одна библиотека предупреждает) и pnpm (`corepack enable pnpm`).

```
pnpm install
copy .env.example .env.local     # заполнить значения (секрет и пароли)
pnpm db:migrate                  # создать таблицы
pnpm db:seed                     # 1 админ, 5 сотрудников, 5 клиентов, 5 заявок (всё вымышленное)
pnpm settings:workdays 1,2,3,4,5 # рабочие дни (1 = пн … 7 = вс); в выходные опоздания не считаются
pnpm sim                         # имитация движения: включить / выключить (или кнопкой у админа на «Карте» и «Плане офиса»)
pnpm track                       # добавить сотрудника bobur, за которым админ следит по телефону
pnpm phone                       # вход с телефона по HTTPS (вместе с pnpm dev), телефон в той же сети Wi-Fi
pnpm tunnel                      # временный адрес https://….trycloudflare.com для проверки с телефона где угодно (вместе с pnpm dev)
pnpm mcp                         # MCP-сервер для ИИ-агента (нужен ключ AGENT_API_TOKEN в .env.local, см. mcp-server/README.md)
pnpm dev                         # http://localhost:3000
```

Логины: `admin` (администратор), `aziz`, `timur`, `nilufar`, `kamila`, `sherzod` (сотрудники).
Пароли — в `.env.local`: `SEED_ADMIN_PASSWORD` и `SEED_EMPLOYEE_PASSWORD`. Этот файл не попадает в git.

## Проверки

```
pnpm lint
pnpm typecheck
pnpm test
```

Карта: MapLibre + бесплатные тайлы OpenFreeMap, без ключей. Файл воркера карты копируется в `public/maplibre/` автоматически при `pnpm install` / `pnpm dev`.
