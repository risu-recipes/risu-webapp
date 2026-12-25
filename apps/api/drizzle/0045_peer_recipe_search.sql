CREATE VIRTUAL TABLE `peer_recipe_search` USING fts5(title, description, ingredients, tokenize = 'unicode61 remove_diacritics 2', prefix = '2 3');--> statement-breakpoint
CREATE TRIGGER `peer_recipes_search_insert` AFTER INSERT ON `peer_recipes` BEGIN
	INSERT INTO `peer_recipe_search` (rowid, title, description, ingredients) VALUES (new.id, new.title, new.entry ->> '$.description', coalesce((SELECT group_concat(value, ' ') FROM json_each(new.entry, '$.ingredients')), ''));
END;--> statement-breakpoint
CREATE TRIGGER `peer_recipes_search_update` AFTER UPDATE OF `entry` ON `peer_recipes` BEGIN
	DELETE FROM `peer_recipe_search` WHERE rowid = old.id;
	INSERT INTO `peer_recipe_search` (rowid, title, description, ingredients) VALUES (new.id, new.title, new.entry ->> '$.description', coalesce((SELECT group_concat(value, ' ') FROM json_each(new.entry, '$.ingredients')), ''));
END;--> statement-breakpoint
CREATE TRIGGER `peer_recipes_search_delete` AFTER DELETE ON `peer_recipes` BEGIN
	DELETE FROM `peer_recipe_search` WHERE rowid = old.id;
END;
