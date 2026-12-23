PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_workplaces` (
	`id` text PRIMARY KEY NOT NULL,
	`code` text NOT NULL,
	`x` real NOT NULL,
	`y` real NOT NULL,
	`employee_id` text,
	FOREIGN KEY (`employee_id`) REFERENCES `employees`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
INSERT INTO `__new_workplaces`("id", "code", "x", "y", "employee_id") SELECT "id", "code", "x", "y", "employee_id" FROM `workplaces`;--> statement-breakpoint
DROP TABLE `workplaces`;--> statement-breakpoint
ALTER TABLE `__new_workplaces` RENAME TO `workplaces`;--> statement-breakpoint
PRAGMA foreign_keys=ON;--> statement-breakpoint
CREATE UNIQUE INDEX `workplaces_code_unique` ON `workplaces` (`code`);--> statement-breakpoint
CREATE UNIQUE INDEX `workplaces_employee_id_unique` ON `workplaces` (`employee_id`);