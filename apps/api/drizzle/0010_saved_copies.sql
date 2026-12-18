CREATE TABLE `public_requests` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`recipe_id` text NOT NULL,
	`owner_id` text NOT NULL,
	`requested_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `public_requests_user_recipe_idx` ON `public_requests` (`user_id`,`recipe_id`);--> statement-breakpoint
CREATE TABLE `saved_recipes` (
	`user_id` text NOT NULL,
	`recipe_id` text NOT NULL,
	`owner_id` text NOT NULL,
	`title` text NOT NULL,
	`owner_name` text NOT NULL,
	`saved_at` integer NOT NULL,
	PRIMARY KEY(`user_id`, `recipe_id`),
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `saved_recipes_recipe_idx` ON `saved_recipes` (`recipe_id`);--> statement-breakpoint
ALTER TABLE `recipes` ADD `based_on_recipe_id` text;--> statement-breakpoint
ALTER TABLE `recipes` ADD `based_on_owner_id` text;--> statement-breakpoint
ALTER TABLE `recipes` ADD `based_on_title` text;--> statement-breakpoint
ALTER TABLE `recipes` ADD `based_on_owner_name` text;