CREATE TABLE `log_entries` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`time` integer NOT NULL,
	`level` text NOT NULL,
	`area` text NOT NULL,
	`message` text NOT NULL,
	`fields` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `log_entries_time_idx` ON `log_entries` (`time`);--> statement-breakpoint
CREATE INDEX `log_entries_level_idx` ON `log_entries` (`level`,`time`);--> statement-breakpoint
CREATE INDEX `log_entries_area_idx` ON `log_entries` (`area`,`time`);