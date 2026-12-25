DROP TRIGGER `recipes_search_insert`;--> statement-breakpoint
DROP TRIGGER `recipes_search_update`;--> statement-breakpoint
DROP TRIGGER `recipes_search_delete`;--> statement-breakpoint
CREATE TABLE `recipe_search_rows` (`search_rowid` integer PRIMARY KEY NOT NULL, `recipe_id` text NOT NULL UNIQUE);--> statement-breakpoint
DELETE FROM `recipe_search`;--> statement-breakpoint
INSERT INTO `recipe_search_rows` (recipe_id) SELECT id FROM `recipes`;--> statement-breakpoint
INSERT INTO `recipe_search` (rowid, recipe_id, title, description, ingredients) SELECT m.search_rowid, r.id, r.title, r.description, coalesce((SELECT group_concat(json_extract(i.value, '$.name'), ' ') FROM json_each(r.ingredient_categories) c, json_each(c.value, '$.ingredients') i), '') FROM `recipes` r JOIN `recipe_search_rows` m ON m.recipe_id = r.id;--> statement-breakpoint
CREATE TRIGGER `recipes_search_insert` AFTER INSERT ON `recipes` BEGIN
	INSERT INTO `recipe_search_rows` (recipe_id) VALUES (new.id);
	INSERT INTO `recipe_search` (rowid, recipe_id, title, description, ingredients) VALUES ((SELECT search_rowid FROM `recipe_search_rows` WHERE recipe_id = new.id), new.id, new.title, new.description, coalesce((SELECT group_concat(json_extract(i.value, '$.name'), ' ') FROM json_each(new.ingredient_categories) c, json_each(c.value, '$.ingredients') i), ''));
END;--> statement-breakpoint
CREATE TRIGGER `recipes_search_update` AFTER UPDATE OF `title`, `description`, `ingredient_categories` ON `recipes` BEGIN
	DELETE FROM `recipe_search` WHERE rowid = (SELECT search_rowid FROM `recipe_search_rows` WHERE recipe_id = old.id);
	INSERT INTO `recipe_search` (rowid, recipe_id, title, description, ingredients) VALUES ((SELECT search_rowid FROM `recipe_search_rows` WHERE recipe_id = old.id), new.id, new.title, new.description, coalesce((SELECT group_concat(json_extract(i.value, '$.name'), ' ') FROM json_each(new.ingredient_categories) c, json_each(c.value, '$.ingredients') i), ''));
END;--> statement-breakpoint
CREATE TRIGGER `recipes_search_delete` AFTER DELETE ON `recipes` BEGIN
	DELETE FROM `recipe_search` WHERE rowid = (SELECT search_rowid FROM `recipe_search_rows` WHERE recipe_id = old.id);
	DELETE FROM `recipe_search_rows` WHERE recipe_id = old.id;
END;
