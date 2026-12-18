ALTER TABLE `meal_plan_entries` ADD `touched` integer DEFAULT false NOT NULL;--> statement-breakpoint
UPDATE `meal_plan_entries` SET `touched` = true WHERE `source_type` = 'rule' AND (`servings` IS NOT NULL OR `note` <> '');
