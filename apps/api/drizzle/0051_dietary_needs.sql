CREATE TABLE `dietary_needs` (
	`user_id` text PRIMARY KEY NOT NULL,
	`diet` text,
	`avoids` text NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
ALTER TABLE `meal_plan_rules` ADD `diet` text;--> statement-breakpoint
ALTER TABLE `meal_plan_rules` ADD `avoids` text DEFAULT '[]' NOT NULL;--> statement-breakpoint
ALTER TABLE `meal_plan_rules` ADD `ignore_dietary_needs` integer DEFAULT false NOT NULL;