CREATE TABLE `foods` (
	`id` text PRIMARY KEY NOT NULL,
	`kind` text NOT NULL,
	`data` text,
	`deleted` integer DEFAULT false NOT NULL,
	`created_by` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`created_by`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE TABLE `ignored_food_names` (
	`name` text PRIMARY KEY NOT NULL,
	`label` text NOT NULL,
	`created_by` text,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`created_by`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE TABLE `recipe_foods` (
	`recipe_id` text NOT NULL,
	`food_id` text NOT NULL,
	`grams` real,
	PRIMARY KEY(`recipe_id`, `food_id`),
	FOREIGN KEY (`recipe_id`) REFERENCES `recipes`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `recipe_foods_food_idx` ON `recipe_foods` (`food_id`);