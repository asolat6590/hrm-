CREATE TABLE `office_plan` (
	`id` integer PRIMARY KEY NOT NULL,
	`image_file` text,
	`width` integer DEFAULT 1600 NOT NULL,
	`height` integer DEFAULT 1000 NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL
);
--> statement-breakpoint
CREATE TABLE `office_zones` (
	`id` text PRIMARY KEY NOT NULL,
	`kind` text NOT NULL,
	`label` text,
	`x` real NOT NULL,
	`y` real NOT NULL,
	`w` real NOT NULL,
	`h` real NOT NULL
);
--> statement-breakpoint
ALTER TABLE `workplaces` ADD `pc_code` text;--> statement-breakpoint
CREATE UNIQUE INDEX `workplaces_pc_code_unique` ON `workplaces` (`pc_code`);