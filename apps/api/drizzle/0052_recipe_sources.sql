CREATE TABLE `recipe_sources` (
	`key` text PRIMARY KEY NOT NULL,
	`kind` text NOT NULL,
	`address` text,
	`api_key_cipher` text,
	`is_shown` integer DEFAULT true NOT NULL,
	`tried_at` integer,
	`problem` text,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`key`) REFERENCES `peers`(`key`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `source_recipes` (
	`id` integer PRIMARY KEY NOT NULL,
	`recipe` text NOT NULL,
	`pictures` text NOT NULL,
	`original_url` text,
	FOREIGN KEY (`id`) REFERENCES `peer_recipes`(`id`) ON UPDATE no action ON DELETE cascade
);
