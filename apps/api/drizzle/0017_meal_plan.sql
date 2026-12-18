CREATE TABLE `meal_plan_entries` (
	`id` text PRIMARY KEY NOT NULL,
	`plan_id` text NOT NULL,
	`date` text NOT NULL,
	`slot_id` text NOT NULL,
	`cleared` integer DEFAULT false NOT NULL,
	`recipe_id` text,
	`title` text DEFAULT '' NOT NULL,
	`servings` real,
	`note` text DEFAULT '' NOT NULL,
	`source_type` text NOT NULL,
	`rule_id` text,
	`rule_name` text,
	`added_by` text,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`plan_id`) REFERENCES `meal_plans`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`slot_id`) REFERENCES `meal_plan_slots`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `meal_plan_entries_slot_unique` ON `meal_plan_entries` (`plan_id`,`date`,`slot_id`);--> statement-breakpoint
CREATE INDEX `meal_plan_entries_recipe_idx` ON `meal_plan_entries` (`recipe_id`);--> statement-breakpoint
CREATE TABLE `meal_plan_rules` (
	`id` text PRIMARY KEY NOT NULL,
	`plan_id` text NOT NULL,
	`name` text NOT NULL,
	`slot_ids` text NOT NULL,
	`weekdays` text NOT NULL,
	`category_ids` text NOT NULL,
	`label_id` text,
	`label_scope` text NOT NULL,
	`max_total_minutes` integer,
	`max_difficulty` integer,
	`no_repeat_days` integer,
	`not_cooked_days` integer,
	`created_by` text,
	`position` integer NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`plan_id`) REFERENCES `meal_plans`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `meal_plan_rules_plan_idx` ON `meal_plan_rules` (`plan_id`);--> statement-breakpoint
CREATE TABLE `meal_plan_slots` (
	`id` text PRIMARY KEY NOT NULL,
	`plan_id` text NOT NULL,
	`name` text NOT NULL,
	`key` text,
	`position` integer NOT NULL,
	FOREIGN KEY (`plan_id`) REFERENCES `meal_plans`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `meal_plan_slots_plan_idx` ON `meal_plan_slots` (`plan_id`);--> statement-breakpoint
CREATE TABLE `meal_plans` (
	`id` text PRIMARY KEY NOT NULL,
	`owner_type` text NOT NULL,
	`owner_id` text NOT NULL,
	`fill_days` integer DEFAULT 7 NOT NULL,
	`last_filled_on` text,
	`version` integer DEFAULT 0 NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `meal_plans_owner_unique` ON `meal_plans` (`owner_type`,`owner_id`);