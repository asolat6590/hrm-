CREATE TABLE `attendance_events` (
	`id` text PRIMARY KEY NOT NULL,
	`employee_id` text NOT NULL,
	`type` text NOT NULL,
	`reason` text,
	`request_id` text,
	`occurred_at` integer NOT NULL,
	`source` text DEFAULT 'self' NOT NULL,
	`note` text,
	FOREIGN KEY (`employee_id`) REFERENCES `employees`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`request_id`) REFERENCES `requests`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `attendance_employee_time_idx` ON `attendance_events` (`employee_id`,`occurred_at`);--> statement-breakpoint
CREATE TABLE `settings` (
	`id` integer PRIMARY KEY NOT NULL,
	`workday_start` text DEFAULT '09:00' NOT NULL,
	`late_grace_minutes` integer DEFAULT 5 NOT NULL,
	`working_days` text DEFAULT '1,2,3,4,5' NOT NULL,
	`auto_close_time` text DEFAULT '23:59' NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL
);
--> statement-breakpoint
CREATE TABLE `work_days` (
	`id` text PRIMARY KEY NOT NULL,
	`employee_id` text NOT NULL,
	`date` text NOT NULL,
	`first_check_in` integer NOT NULL,
	`last_check_out` integer,
	`is_late` integer DEFAULT false NOT NULL,
	`late_minutes` integer DEFAULT 0 NOT NULL,
	`auto_closed` integer DEFAULT false NOT NULL,
	FOREIGN KEY (`employee_id`) REFERENCES `employees`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `work_days_employee_date_idx` ON `work_days` (`employee_id`,`date`);--> statement-breakpoint
CREATE INDEX `work_days_date_idx` ON `work_days` (`date`);