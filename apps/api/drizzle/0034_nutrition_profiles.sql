CREATE TABLE `nutrition_profiles` (
	`user_id` text PRIMARY KEY NOT NULL,
	`formula` text,
	`birth_year` integer,
	`height_cm` integer,
	`weight_kg` real,
	`activity` text,
	`goal` text,
	`own_kcal` integer,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
