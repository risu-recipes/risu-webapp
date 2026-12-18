ALTER TABLE `saved_recipes` ADD `recipe_deleted_at` integer;
--> statement-breakpoint
-- Hand-written: saved entries whose recipe is already gone count as deleted from now on
UPDATE `saved_recipes` SET `recipe_deleted_at` = CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER) WHERE `recipe_id` NOT IN (SELECT `id` FROM `recipes`);
