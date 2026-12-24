CREATE TABLE `staples` (
	`id` text PRIMARY KEY NOT NULL,
	`owner_type` text NOT NULL,
	`owner_id` text NOT NULL,
	`food_ids` text NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `staples_owner_unique` ON `staples` (`owner_type`,`owner_id`);--> statement-breakpoint
ALTER TABLE `recipe_foods` ADD `small` integer DEFAULT false NOT NULL;