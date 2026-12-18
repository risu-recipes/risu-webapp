-- Hand-written: every existing account gets a username made from its display name (else its account name), like
-- generateUsername in lib/users/usernames.ts: lower case, letters spelled without marks, everything else becomes
-- "-", short ones get "user-" in front, empty ones become "user", and a number goes on when it is taken or reserved.
-- SQLite cannot add a NOT NULL column without a default, so the table is rebuilt once the values are in.
ALTER TABLE `user` ADD `username` text;
--> statement-breakpoint
CREATE TEMP TABLE `username_slugs` AS
WITH RECURSIVE `walk`(`id`, `rest`, `slug`) AS (
	SELECT `id`, lower(coalesce(nullif(trim(`display_name`), ''), `name`)), '' FROM `user` WHERE `id` <> 'deleted-user'
	UNION ALL
	SELECT `id`, substr(`rest`, 2), `slug` || CASE
		WHEN substr(`rest`, 1, 1) GLOB '[a-z0-9_]' THEN substr(`rest`, 1, 1)
		WHEN instr('äÄæÆ', substr(`rest`, 1, 1)) > 0 THEN 'ae'
		WHEN instr('öÖœŒ', substr(`rest`, 1, 1)) > 0 THEN 'oe'
		WHEN instr('üÜ', substr(`rest`, 1, 1)) > 0 THEN 'ue'
		WHEN substr(`rest`, 1, 1) = 'ß' THEN 'ss'
		WHEN instr('àáâãåāăąÀÁÂÃÅĀĂĄ', substr(`rest`, 1, 1)) > 0 THEN 'a'
		WHEN instr('çćčÇĆČ', substr(`rest`, 1, 1)) > 0 THEN 'c'
		WHEN instr('ďđĎĐ', substr(`rest`, 1, 1)) > 0 THEN 'd'
		WHEN instr('èéêëēėęěÈÉÊËĒĖĘĚ', substr(`rest`, 1, 1)) > 0 THEN 'e'
		WHEN instr('ğĞ', substr(`rest`, 1, 1)) > 0 THEN 'g'
		WHEN instr('ìíîïīįıÌÍÎÏĪĮİ', substr(`rest`, 1, 1)) > 0 THEN 'i'
		WHEN instr('łľĺŁĽĹ', substr(`rest`, 1, 1)) > 0 THEN 'l'
		WHEN instr('ñńňÑŃŇ', substr(`rest`, 1, 1)) > 0 THEN 'n'
		WHEN instr('òóôõøōőÒÓÔÕØŌŐ', substr(`rest`, 1, 1)) > 0 THEN 'o'
		WHEN instr('řŕŘŔ', substr(`rest`, 1, 1)) > 0 THEN 'r'
		WHEN instr('śšşŚŠŞ', substr(`rest`, 1, 1)) > 0 THEN 's'
		WHEN instr('ťţŤŢ', substr(`rest`, 1, 1)) > 0 THEN 't'
		WHEN instr('ùúûūůűųÙÚÛŪŮŰŲ', substr(`rest`, 1, 1)) > 0 THEN 'u'
		WHEN instr('ýÿÝŸ', substr(`rest`, 1, 1)) > 0 THEN 'y'
		WHEN instr('źżžŹŻŽ', substr(`rest`, 1, 1)) > 0 THEN 'z'
		WHEN `slug` = '' OR substr(`slug`, -1) = '-' THEN ''
		ELSE '-'
	END
	FROM `walk` WHERE `rest` <> ''
)
SELECT `id`, rtrim(substr(ltrim(rtrim(`slug`, '-_'), '-_'), 1, 30), '-_') AS `slug` FROM `walk` WHERE `rest` = '';
--> statement-breakpoint
CREATE TEMP TABLE `username_numbered` AS
SELECT `id`, `base`, row_number() OVER (PARTITION BY `base` ORDER BY `created_at`, `id`) + (CASE WHEN `base` IN (
	'add-recipe', 'admin', 'administrator', 'api', 'assets', 'auth', 'calendar', 'categories', 'collections', 'deleted-user',
	'discover', 'edit', 'forgot-password', 'health', 'help', 'household', 'invite', 'login', 'logout', 'mcp', 'me', 'meal-plan',
	'moderator', 'notifications', 'null', 'openapi', 'recipe', 'recipes', 'register', 'reset-password', 'root', 's', 'settings',
	'setup', 'shared', 'shopping-list', 'support', 'system', 'u', 'undefined', 'users'
) THEN 1 ELSE 0 END) AS `number`
FROM (
	SELECT `s`.`id`, `u`.`created_at`, CASE WHEN length(`s`.`slug`) = 0 THEN 'user' WHEN length(`s`.`slug`) < 3 THEN 'user-' || `s`.`slug` ELSE `s`.`slug` END AS `base`
	FROM `username_slugs` `s` JOIN `user` `u` ON `u`.`id` = `s`.`id`
);
--> statement-breakpoint
UPDATE `user` SET `username` = (
	SELECT CASE WHEN `n`.`number` = 1 THEN `n`.`base` ELSE substr(`n`.`base`, 1, 30 - length(`n`.`number`)) || `n`.`number` END
	FROM `username_numbered` `n` WHERE `n`.`id` = `user`.`id`
);
--> statement-breakpoint
UPDATE `user` SET `username` = 'deleted-user' WHERE `id` = 'deleted-user';
--> statement-breakpoint
-- A numbered name can still meet a name someone has as it is ("anna2"): the later account gets a random ending
UPDATE `user` SET `username` = substr(`username`, 1, 21) || '-' || lower(hex(randomblob(4)))
WHERE `id` IN (
	SELECT `later`.`id` FROM `user` `later` JOIN `user` `earlier` ON `earlier`.`username` = `later`.`username`
	AND (`earlier`.`created_at` < `later`.`created_at` OR (`earlier`.`created_at` = `later`.`created_at` AND `earlier`.`id` < `later`.`id`))
);
--> statement-breakpoint
DROP TABLE `username_slugs`;
--> statement-breakpoint
DROP TABLE `username_numbered`;
--> statement-breakpoint
CREATE TABLE `__new_user` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`username` text NOT NULL,
	`email` text NOT NULL,
	`email_verified` integer DEFAULT false NOT NULL,
	`image` text,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`role` text DEFAULT 'user' NOT NULL,
	`banned` integer DEFAULT false,
	`ban_reason` text,
	`ban_expires` integer,
	`two_factor_enabled` integer DEFAULT false,
	`display_name` text,
	`bio` text,
	`locale` text,
	`timezone` text,
	`units` text DEFAULT 'original' NOT NULL,
	`theme` text DEFAULT 'system' NOT NULL
);
--> statement-breakpoint
INSERT INTO `__new_user`("id", "name", "username", "email", "email_verified", "image", "created_at", "updated_at", "role", "banned", "ban_reason", "ban_expires", "two_factor_enabled", "display_name", "bio", "locale", "timezone", "units", "theme") SELECT "id", "name", "username", "email", "email_verified", "image", "created_at", "updated_at", "role", "banned", "ban_reason", "ban_expires", "two_factor_enabled", "display_name", "bio", "locale", "timezone", "units", "theme" FROM `user`;
--> statement-breakpoint
DROP TABLE `user`;
--> statement-breakpoint
ALTER TABLE `__new_user` RENAME TO `user`;
--> statement-breakpoint
CREATE UNIQUE INDEX `user_email_unique` ON `user` (`email`);
--> statement-breakpoint
CREATE UNIQUE INDEX `user_username_unique` ON `user` (`username`);
