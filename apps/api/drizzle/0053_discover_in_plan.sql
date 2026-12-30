CREATE TABLE `cooked_elsewhere` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`peer_key` text NOT NULL,
	`recipe_id` text NOT NULL,
	`title` text NOT NULL,
	`cooked_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `cooked_elsewhere_user_idx` ON `cooked_elsewhere` (`user_id`,`cooked_at`);--> statement-breakpoint
CREATE TABLE `planned_recipes` (
	`id` text PRIMARY KEY NOT NULL,
	`plan_id` text NOT NULL,
	`peer_key` text NOT NULL,
	`recipe_id` text NOT NULL,
	`peer_name` text NOT NULL,
	`recipe` text NOT NULL,
	`pictures` text,
	`original_url` text,
	FOREIGN KEY (`plan_id`) REFERENCES `meal_plans`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `planned_recipes_plan_recipe_unique` ON `planned_recipes` (`plan_id`,`peer_key`,`recipe_id`);--> statement-breakpoint
ALTER TABLE `meal_plan_entries` ADD `planned_recipe_id` text REFERENCES planned_recipes(id);--> statement-breakpoint
CREATE INDEX `meal_plan_entries_planned_recipe_idx` ON `meal_plan_entries` (`planned_recipe_id`);--> statement-breakpoint
ALTER TABLE `meal_plan_rules` ADD `include_discover` integer DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `shopping_list_recipes` ADD `outside_ref` text;