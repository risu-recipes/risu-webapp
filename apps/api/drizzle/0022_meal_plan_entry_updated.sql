ALTER TABLE `meal_plan_entries` ADD `updated_at` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
UPDATE `meal_plan_entries` SET `updated_at` = `created_at`;
