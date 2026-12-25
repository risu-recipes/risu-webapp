CREATE TABLE `communities` (
	`id` text PRIMARY KEY NOT NULL,
	`list` text NOT NULL,
	`signature` text NOT NULL,
	`handovers` text DEFAULT '[]' NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `community_invites` (
	`id` text PRIMARY KEY NOT NULL,
	`community_id` text NOT NULL,
	`token_hash` text NOT NULL,
	`label` text NOT NULL,
	`created_by` text,
	`expires_at` integer NOT NULL,
	`used_at` integer,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`community_id`) REFERENCES `communities`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`created_by`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE UNIQUE INDEX `community_invites_token_hash_unique` ON `community_invites` (`token_hash`);--> statement-breakpoint
CREATE INDEX `community_invites_community_idx` ON `community_invites` (`community_id`);--> statement-breakpoint
CREATE TABLE `peer_recipes` (
	`id` integer PRIMARY KEY NOT NULL,
	`peer_key` text NOT NULL,
	`recipe_id` text NOT NULL,
	`version` text NOT NULL,
	`title` text NOT NULL,
	`language` text NOT NULL,
	`total_time` integer NOT NULL,
	`stars` real NOT NULL,
	`rating_count` integer NOT NULL,
	`category_names` text NOT NULL,
	`copy_of_peer_key` text,
	`copy_of_recipe_id` text,
	`entry` text NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`peer_key`) REFERENCES `peers`(`key`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `peer_recipes_peer_recipe_unique` ON `peer_recipes` (`peer_key`,`recipe_id`);--> statement-breakpoint
CREATE TABLE `peers` (
	`key` text PRIMARY KEY NOT NULL,
	`name` text,
	`synced_at` integer,
	`failing_since` integer,
	`needs_update` integer DEFAULT false NOT NULL
);
--> statement-breakpoint
ALTER TABLE `recipes` ADD `based_on_peer_key` text;--> statement-breakpoint
ALTER TABLE `reports` ADD `reporter_server` text;