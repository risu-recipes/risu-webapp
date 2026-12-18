CREATE TABLE `cooked_events` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`recipe_id` text NOT NULL,
	`household_id` text,
	`cooked_at` integer NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`recipe_id`) REFERENCES `recipes`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `cooked_events_recipe_idx` ON `cooked_events` (`recipe_id`,`cooked_at`);--> statement-breakpoint
CREATE INDEX `cooked_events_user_idx` ON `cooked_events` (`user_id`);