CREATE TABLE `recipe_contents` (
	`recipe_id` text NOT NULL,
	`content` text NOT NULL,
	PRIMARY KEY(`recipe_id`, `content`),
	FOREIGN KEY (`recipe_id`) REFERENCES `recipes`(`id`) ON UPDATE no action ON DELETE cascade
);
