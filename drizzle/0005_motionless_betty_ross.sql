CREATE TABLE `employee_positions` (
	`employee_id` text PRIMARY KEY NOT NULL,
	`kind` text NOT NULL,
	`x` real,
	`y` real,
	`lat` real,
	`lng` real,
	`accuracy_m` real,
	`source` text NOT NULL,
	`recorded_at` integer NOT NULL,
	FOREIGN KEY (`employee_id`) REFERENCES `employees`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `location_points` (
	`id` text PRIMARY KEY NOT NULL,
	`employee_id` text NOT NULL,
	`work_day_id` text NOT NULL,
	`kind` text NOT NULL,
	`x` real,
	`y` real,
	`lat` real,
	`lng` real,
	`accuracy_m` real,
	`source` text NOT NULL,
	`recorded_at` integer NOT NULL,
	FOREIGN KEY (`employee_id`) REFERENCES `employees`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`work_day_id`) REFERENCES `work_days`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `location_points_employee_time_idx` ON `location_points` (`employee_id`,`recorded_at`);--> statement-breakpoint
ALTER TABLE `settings` ADD `location_interval_minutes` integer DEFAULT 5 NOT NULL;--> statement-breakpoint
ALTER TABLE `settings` ADD `office_name` text DEFAULT 'Офис веб-студии' NOT NULL;--> statement-breakpoint
ALTER TABLE `settings` ADD `office_lat` real DEFAULT 41.3111 NOT NULL;--> statement-breakpoint
ALTER TABLE `settings` ADD `office_lng` real DEFAULT 69.2797 NOT NULL;