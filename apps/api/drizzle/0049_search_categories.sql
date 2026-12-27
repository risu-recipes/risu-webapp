DROP TRIGGER `recipes_search_insert`;--> statement-breakpoint
DROP TRIGGER `recipes_search_update`;--> statement-breakpoint
DROP TRIGGER `recipes_search_delete`;--> statement-breakpoint
DROP TRIGGER `peer_recipes_search_insert`;--> statement-breakpoint
DROP TRIGGER `peer_recipes_search_update`;--> statement-breakpoint
DROP TRIGGER `peer_recipes_search_delete`;--> statement-breakpoint
DROP TABLE `recipe_search`;--> statement-breakpoint
DROP TABLE `peer_recipe_search`;--> statement-breakpoint
CREATE VIRTUAL TABLE `recipe_search` USING fts5(recipe_id UNINDEXED, title, description, ingredients, categories, tokenize = 'unicode61 remove_diacritics 2', prefix = '2 3');--> statement-breakpoint
INSERT INTO `recipe_search` (rowid, recipe_id, title, description, ingredients, categories) SELECT m.search_rowid, r.id, r.title, r.description, coalesce((SELECT group_concat(json_extract(i.value, '$.name'), ' ') FROM json_each(r.ingredient_categories) c, json_each(c.value, '$.ingredients') i), ''), coalesce((SELECT group_concat(c.name, ' ') FROM `recipe_categories` rc JOIN `categories` c ON c.id = rc.category_id WHERE rc.recipe_id = r.id), '') FROM `recipes` r JOIN `recipe_search_rows` m ON m.recipe_id = r.id;--> statement-breakpoint
CREATE TRIGGER `recipes_search_insert` AFTER INSERT ON `recipes` BEGIN
	INSERT INTO `recipe_search_rows` (recipe_id) VALUES (new.id);
	INSERT INTO `recipe_search` (rowid, recipe_id, title, description, ingredients, categories) VALUES ((SELECT search_rowid FROM `recipe_search_rows` WHERE recipe_id = new.id), new.id, new.title, new.description, coalesce((SELECT group_concat(json_extract(i.value, '$.name'), ' ') FROM json_each(new.ingredient_categories) c, json_each(c.value, '$.ingredients') i), ''), '');
END;--> statement-breakpoint
CREATE TRIGGER `recipes_search_update` AFTER UPDATE OF `title`, `description`, `ingredient_categories` ON `recipes` BEGIN
	UPDATE `recipe_search` SET title = new.title, description = new.description, ingredients = coalesce((SELECT group_concat(json_extract(i.value, '$.name'), ' ') FROM json_each(new.ingredient_categories) c, json_each(c.value, '$.ingredients') i), '') WHERE rowid = (SELECT search_rowid FROM `recipe_search_rows` WHERE recipe_id = new.id);
END;--> statement-breakpoint
CREATE TRIGGER `recipes_search_delete` AFTER DELETE ON `recipes` BEGIN
	DELETE FROM `recipe_search` WHERE rowid = (SELECT search_rowid FROM `recipe_search_rows` WHERE recipe_id = old.id);
	DELETE FROM `recipe_search_rows` WHERE recipe_id = old.id;
END;--> statement-breakpoint
CREATE TRIGGER `recipe_categories_search_insert` AFTER INSERT ON `recipe_categories` BEGIN
	UPDATE `recipe_search` SET categories = coalesce((SELECT group_concat(c.name, ' ') FROM `recipe_categories` rc JOIN `categories` c ON c.id = rc.category_id WHERE rc.recipe_id = new.recipe_id), '') WHERE rowid = (SELECT search_rowid FROM `recipe_search_rows` WHERE recipe_id = new.recipe_id);
END;--> statement-breakpoint
CREATE TRIGGER `recipe_categories_search_delete` AFTER DELETE ON `recipe_categories` BEGIN
	UPDATE `recipe_search` SET categories = coalesce((SELECT group_concat(c.name, ' ') FROM `recipe_categories` rc JOIN `categories` c ON c.id = rc.category_id WHERE rc.recipe_id = old.recipe_id), '') WHERE rowid = (SELECT search_rowid FROM `recipe_search_rows` WHERE recipe_id = old.recipe_id);
END;--> statement-breakpoint
CREATE TRIGGER `categories_search_update` AFTER UPDATE OF `name` ON `categories` WHEN new.name <> old.name BEGIN
	UPDATE `recipe_search` SET categories = coalesce((SELECT group_concat(c.name, ' ') FROM `recipe_categories` rc JOIN `categories` c ON c.id = rc.category_id WHERE rc.recipe_id = recipe_search.recipe_id), '') WHERE rowid IN (SELECT m.search_rowid FROM `recipe_categories` rc JOIN `recipe_search_rows` m ON m.recipe_id = rc.recipe_id WHERE rc.category_id = new.id);
END;--> statement-breakpoint
CREATE VIRTUAL TABLE `peer_recipe_search` USING fts5(title, description, ingredients, categories, tokenize = 'unicode61 remove_diacritics 2', prefix = '2 3');--> statement-breakpoint
INSERT INTO `peer_recipe_search` (rowid, title, description, ingredients, categories) SELECT p.id, p.title, p.entry ->> '$.description', coalesce((SELECT group_concat(value, ' ') FROM json_each(p.entry, '$.ingredients')), ''), coalesce((SELECT group_concat(value, ' ') FROM json_each(p.entry, '$.categories')), '') FROM `peer_recipes` p;--> statement-breakpoint
CREATE TRIGGER `peer_recipes_search_insert` AFTER INSERT ON `peer_recipes` BEGIN
	INSERT INTO `peer_recipe_search` (rowid, title, description, ingredients, categories) VALUES (new.id, new.title, new.entry ->> '$.description', coalesce((SELECT group_concat(value, ' ') FROM json_each(new.entry, '$.ingredients')), ''), coalesce((SELECT group_concat(value, ' ') FROM json_each(new.entry, '$.categories')), ''));
END;--> statement-breakpoint
CREATE TRIGGER `peer_recipes_search_update` AFTER UPDATE OF `entry` ON `peer_recipes` BEGIN
	DELETE FROM `peer_recipe_search` WHERE rowid = old.id;
	INSERT INTO `peer_recipe_search` (rowid, title, description, ingredients, categories) VALUES (new.id, new.title, new.entry ->> '$.description', coalesce((SELECT group_concat(value, ' ') FROM json_each(new.entry, '$.ingredients')), ''), coalesce((SELECT group_concat(value, ' ') FROM json_each(new.entry, '$.categories')), ''));
END;--> statement-breakpoint
CREATE TRIGGER `peer_recipes_search_delete` AFTER DELETE ON `peer_recipes` BEGIN
	DELETE FROM `peer_recipe_search` WHERE rowid = old.id;
END;
