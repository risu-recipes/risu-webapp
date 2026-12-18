CREATE TABLE `recipes` (
	`id` text PRIMARY KEY NOT NULL,
	`owner_id` text NOT NULL,
	`title` text NOT NULL,
	`description` text NOT NULL,
	`language` text NOT NULL,
	`visibility` text NOT NULL,
	`difficulty` integer NOT NULL,
	`rating` integer,
	`prep_time` integer NOT NULL,
	`cooking_time` integer NOT NULL,
	`amounts_to` text NOT NULL,
	`ingredient_categories` text NOT NULL,
	`step_categories` text NOT NULL,
	`note` text NOT NULL,
	`sources` text NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`owner_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `recipes_owner_idx` ON `recipes` (`owner_id`);--> statement-breakpoint
CREATE INDEX `recipes_visibility_idx` ON `recipes` (`visibility`);