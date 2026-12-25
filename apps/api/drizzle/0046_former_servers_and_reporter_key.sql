ALTER TABLE `communities` ADD `former` text DEFAULT '[]' NOT NULL;--> statement-breakpoint
ALTER TABLE `reports` ADD `reporter_server_key` text;