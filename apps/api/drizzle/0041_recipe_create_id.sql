ALTER TABLE `recipes` ADD `create_id` text;--> statement-breakpoint
CREATE UNIQUE INDEX `recipes_owner_create_id_idx` ON `recipes` (`owner_id`,`create_id`);--> statement-breakpoint
ALTER TABLE `cooked_events` DROP COLUMN `household_id`;