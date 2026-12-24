ALTER TABLE `meal_plans` ADD `use_up_ingredients` integer DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE `shopping_list_recipes` ADD `partial` integer DEFAULT false NOT NULL;