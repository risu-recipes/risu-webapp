CREATE VIRTUAL TABLE `recipe_search` USING fts5(recipe_id UNINDEXED, title, description, ingredients, tokenize = 'unicode61 remove_diacritics 2', prefix = '2 3');--> statement-breakpoint
INSERT INTO `recipe_search` (recipe_id, title, description, ingredients) SELECT r.id, r.title, r.description, coalesce((SELECT group_concat(json_extract(i.value, '$.name'), ' ') FROM json_each(r.ingredient_categories) c, json_each(c.value, '$.ingredients') i), '') FROM `recipes` r;--> statement-breakpoint
CREATE TRIGGER `recipes_search_insert` AFTER INSERT ON `recipes` BEGIN
	INSERT INTO `recipe_search` (recipe_id, title, description, ingredients) VALUES (new.id, new.title, new.description, coalesce((SELECT group_concat(json_extract(i.value, '$.name'), ' ') FROM json_each(new.ingredient_categories) c, json_each(c.value, '$.ingredients') i), ''));
END;--> statement-breakpoint
CREATE TRIGGER `recipes_search_update` AFTER UPDATE OF `title`, `description`, `ingredient_categories` ON `recipes` BEGIN
	DELETE FROM `recipe_search` WHERE recipe_id = old.id;
	INSERT INTO `recipe_search` (recipe_id, title, description, ingredients) VALUES (new.id, new.title, new.description, coalesce((SELECT group_concat(json_extract(i.value, '$.name'), ' ') FROM json_each(new.ingredient_categories) c, json_each(c.value, '$.ingredients') i), ''));
END;--> statement-breakpoint
CREATE TRIGGER `recipes_search_delete` AFTER DELETE ON `recipes` BEGIN
	DELETE FROM `recipe_search` WHERE recipe_id = old.id;
END;
