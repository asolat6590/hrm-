import { sql } from "drizzle-orm";
import {
  index,
  integer,
  real,
  sqliteTable,
  text,
  uniqueIndex,
} from "drizzle-orm/sqlite-core";

const now = sql`(cast(unixepoch('subsecond') * 1000 as integer))`;

const createdAt = () =>
  integer("created_at", { mode: "timestamp_ms" }).default(now).notNull();
const updatedAt = () =>
  integer("updated_at", { mode: "timestamp_ms" })
    .default(now)
    .$onUpdate(() => new Date())
    .notNull();

/* ───────────── Better Auth tables (login, sessions, password hashes) ───────────── */

export const user = sqliteTable("user", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: integer("email_verified", { mode: "boolean" })
    .default(false)
    .notNull(),
  image: text("image"),
  username: text("username").unique(),
  displayUsername: text("display_username"),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const session = sqliteTable("session", {
  id: text("id").primaryKey(),
  expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
  token: text("token").notNull().unique(),
  ipAddress: text("ip_address"),
  userAgent: text("user_agent"),
  userId: text("user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

/** `password` holds a scrypt hash created by Better Auth, never plain text. */
export const account = sqliteTable("account", {
  id: text("id").primaryKey(),
  accountId: text("account_id").notNull(),
  providerId: text("provider_id").notNull(),
  userId: text("user_id")
    .notNull()
    .references(() => user.id, { onDelete: "cascade" }),
  accessToken: text("access_token"),
  refreshToken: text("refresh_token"),
  idToken: text("id_token"),
  accessTokenExpiresAt: integer("access_token_expires_at", {
    mode: "timestamp_ms",
  }),
  refreshTokenExpiresAt: integer("refresh_token_expires_at", {
    mode: "timestamp_ms",
  }),
  scope: text("scope"),
  password: text("password"),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const verification = sqliteTable("verification", {
  id: text("id").primaryKey(),
  identifier: text("identifier").notNull(),
  value: text("value").notNull(),
  expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

/* ───────────── Office CRM tables (see SPEC.md §1) ───────────── */

export const ROLES = ["admin", "employee"] as const;
export type Role = (typeof ROLES)[number];

export const STATUSES = ["off_work", "out_of_office", "in_office"] as const;
export type Status = (typeof STATUSES)[number];

export const EXIT_REASONS = [
  "lunch",
  "client_visit",
  "personal",
  "end_of_day",
] as const;
export type ExitReason = (typeof EXIT_REASONS)[number];

export const employees = sqliteTable("employees", {
  id: text("id")
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID()),
  userId: text("user_id")
    .notNull()
    .unique()
    .references(() => user.id, { onDelete: "cascade" }),
  fullName: text("full_name").notNull(),
  position: text("position").notNull(),
  phone: text("phone"),
  avatarUrl: text("avatar_url"),
  role: text("role", { enum: ROLES }).notNull().default("employee"),
  status: text("status", { enum: STATUSES }).notNull().default("off_work"),
  statusReason: text("status_reason", { enum: EXIT_REASONS }),
  statusChangedAt: integer("status_changed_at", { mode: "timestamp_ms" })
    .default(now)
    .notNull(),
  isActive: integer("is_active", { mode: "boolean" }).notNull().default(true),
  /**
   * Followed on the city map by the phone's geolocation for the whole work day:
   * from "Я пришёл" to "Закончить работу", in the office too.
   */
  phoneTracking: integer("phone_tracking", { mode: "boolean" })
    .notNull()
    .default(false),
  createdAt: createdAt(),
});

export const workplaces = sqliteTable("workplaces", {
  id: text("id")
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID()),
  /** Seat number shown on the plan, e.g. "07". */
  code: text("code").notNull().unique(),
  /**
   * Seat centre as a FRACTION of the plan size (0..1), not pixels —
   * so seats stay in place when the plan is shown at any size.
   */
  x: real("x").notNull(),
  y: real("y").notNull(),
  /** Computer at this seat, e.g. "ПК-07". */
  pcCode: text("pc_code").unique(),
  employeeId: text("employee_id")
    .unique()
    .references(() => employees.id, { onDelete: "set null" }),
});

export const ZONE_KINDS = [
  "open_space",
  "reception",
  "kitchen",
  "meeting",
  "restroom",
  "director",
  "lounge",
  "server",
  "storage",
  "quiet",
  "other",
] as const;
export type ZoneKind = (typeof ZONE_KINDS)[number];

/** Rectangular zones on the plan. x, y, w, h are fractions (0..1) of the plan size. */
export const officeZones = sqliteTable("office_zones", {
  id: text("id")
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID()),
  kind: text("kind", { enum: ZONE_KINDS }).notNull(),
  /** Optional custom name, e.g. "Переговорная «Самарканд»". */
  label: text("label"),
  x: real("x").notNull(),
  y: real("y").notNull(),
  w: real("w").notNull(),
  h: real("h").notNull(),
});

/** One row: the uploaded plan picture (or none → generated drawing). */
export const officePlan = sqliteTable("office_plan", {
  id: integer("id").primaryKey(),
  /** File name inside data/uploads, served by /api/office-plan/image. */
  imageFile: text("image_file"),
  /** Natural size of the picture — keeps the aspect ratio. */
  width: integer("width").notNull().default(1600),
  height: integer("height").notNull().default(1000),
  updatedAt: updatedAt(),
});

export type Employee = typeof employees.$inferSelect;
export type Workplace = typeof workplaces.$inferSelect;
export type OfficeZone = typeof officeZones.$inferSelect;

export const REQUEST_STATUSES = [
  "new",
  "assigned",
  "in_progress",
  "done",
] as const;
export type RequestStatus = (typeof REQUEST_STATUSES)[number];

export const clients = sqliteTable("clients", {
  id: text("id")
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID()),
  name: text("name").notNull(),
  phone: text("phone").notNull(),
  address: text("address").notNull(),
  lat: real("lat").notNull(),
  lng: real("lng").notNull(),
  note: text("note"),
  createdAt: createdAt(),
});

export const requests = sqliteTable(
  "requests",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    /** Human-friendly number: 1001, 1002… */
    number: integer("number").notNull().unique(),
    clientId: text("client_id")
      .notNull()
      .references(() => clients.id, { onDelete: "restrict" }),
    description: text("description").notNull(),
    status: text("status", { enum: REQUEST_STATUSES }).notNull().default("new"),
    assigneeId: text("assignee_id").references(() => employees.id, {
      onDelete: "set null",
    }),
    /** Due date as YYYY-MM-DD (Asia/Tashkent). */
    dueDate: text("due_date"),
    createdBy: text("created_by").references(() => employees.id, {
      onDelete: "set null",
    }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
    closedAt: integer("closed_at", { mode: "timestamp_ms" }),
  },
  (t) => [
    index("requests_status_idx").on(t.status),
    index("requests_assignee_idx").on(t.assigneeId),
  ],
);

export type Client = typeof clients.$inferSelect;
export type Request = typeof requests.$inferSelect;

/* ───────────── Attendance ───────────── */

export const ATTENDANCE_TYPES = ["check_in", "check_out"] as const;
export const ATTENDANCE_SOURCES = ["self", "admin", "auto"] as const;

/** Append-only log of every check-in / check-out. */
export const attendanceEvents = sqliteTable(
  "attendance_events",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    employeeId: text("employee_id")
      .notNull()
      .references(() => employees.id, { onDelete: "cascade" }),
    type: text("type", { enum: ATTENDANCE_TYPES }).notNull(),
    /** Only for check_out. */
    reason: text("reason", { enum: EXIT_REASONS }),
    requestId: text("request_id").references(() => requests.id, {
      onDelete: "set null",
    }),
    occurredAt: integer("occurred_at", { mode: "timestamp_ms" }).notNull(),
    source: text("source", { enum: ATTENDANCE_SOURCES })
      .notNull()
      .default("self"),
    note: text("note"),
  },
  (t) => [index("attendance_employee_time_idx").on(t.employeeId, t.occurredAt)],
);

/** One row per employee per day (Asia/Tashkent date), derived from events. */
export const workDays = sqliteTable(
  "work_days",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    employeeId: text("employee_id")
      .notNull()
      .references(() => employees.id, { onDelete: "cascade" }),
    /** YYYY-MM-DD in Asia/Tashkent. */
    date: text("date").notNull(),
    firstCheckIn: integer("first_check_in", { mode: "timestamp_ms" }).notNull(),
    lastCheckOut: integer("last_check_out", { mode: "timestamp_ms" }),
    isLate: integer("is_late", { mode: "boolean" }).notNull().default(false),
    lateMinutes: integer("late_minutes").notNull().default(0),
    autoClosed: integer("auto_closed", { mode: "boolean" })
      .notNull()
      .default(false),
  },
  (t) => [
    uniqueIndex("work_days_employee_date_idx").on(t.employeeId, t.date),
    index("work_days_date_idx").on(t.date),
  ],
);

/** Single row (id = 1). Work-day rules live here, not in code. */
export const settings = sqliteTable("settings", {
  id: integer("id").primaryKey(),
  /** "HH:MM", Asia/Tashkent. */
  workdayStart: text("workday_start").notNull().default("09:00"),
  lateGraceMinutes: integer("late_grace_minutes").notNull().default(5),
  /** ISO weekdays, 1 = Monday … 7 = Sunday, comma-separated. */
  workingDays: text("working_days").notNull().default("1,2,3,4,5"),
  /** Open days are closed automatically at this time ("HH:MM"). */
  autoCloseTime: text("auto_close_time").notNull().default("23:59"),
  /** Phones send their location this often while out of the office. */
  locationIntervalMinutes: integer("location_interval_minutes")
    .notNull()
    .default(5),
  /** Office point on the city map (fictional address in Tashkent). */
  officeName: text("office_name").notNull().default("Офис веб-студии"),
  officeLat: real("office_lat").notNull().default(41.3111),
  officeLng: real("office_lng").notNull().default(69.2797),
  updatedAt: updatedAt(),
});

/* ───────────── Positions (one intake for simulator, sensors, phones) ───────────── */

/** "indoor" = point on the office plan (x, y as 0…1), "outdoor" = lat/lng. */
export const POSITION_KINDS = ["indoor", "outdoor"] as const;
export const POSITION_SOURCES = ["simulator", "sensor", "phone"] as const;
export type PositionKind = (typeof POSITION_KINDS)[number];
export type PositionSource = (typeof POSITION_SOURCES)[number];

/** Every accepted point; always tied to an open work day. */
export const locationPoints = sqliteTable(
  "location_points",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    employeeId: text("employee_id")
      .notNull()
      .references(() => employees.id, { onDelete: "cascade" }),
    workDayId: text("work_day_id")
      .notNull()
      .references(() => workDays.id, { onDelete: "cascade" }),
    kind: text("kind", { enum: POSITION_KINDS }).notNull(),
    x: real("x"),
    y: real("y"),
    lat: real("lat"),
    lng: real("lng"),
    accuracyM: real("accuracy_m"),
    source: text("source", { enum: POSITION_SOURCES }).notNull(),
    recordedAt: integer("recorded_at", { mode: "timestamp_ms" }).notNull(),
  },
  (t) => [
    index("location_points_employee_time_idx").on(t.employeeId, t.recordedAt),
  ],
);

/** Latest point per employee — what the plan and the map show right now. */
export const employeePositions = sqliteTable("employee_positions", {
  employeeId: text("employee_id")
    .primaryKey()
    .references(() => employees.id, { onDelete: "cascade" }),
  kind: text("kind", { enum: POSITION_KINDS }).notNull(),
  x: real("x"),
  y: real("y"),
  lat: real("lat"),
  lng: real("lng"),
  accuracyM: real("accuracy_m"),
  source: text("source", { enum: POSITION_SOURCES }).notNull(),
  recordedAt: integer("recorded_at", { mode: "timestamp_ms" }).notNull(),
});

export type LocationPoint = typeof locationPoints.$inferSelect;
export type EmployeePosition = typeof employeePositions.$inferSelect;

export type AttendanceEvent = typeof attendanceEvents.$inferSelect;
export type WorkDay = typeof workDays.$inferSelect;
export type Settings = typeof settings.$inferSelect;
