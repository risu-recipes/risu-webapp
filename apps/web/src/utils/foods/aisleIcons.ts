import type { FoodAisle } from "@risu/shared/foods/foodData";
import type { LucideIcon } from "lucide-react";
import { Amphora, Beef, Carrot, Croissant, Fish, Milk, Package, Shapes, Snowflake, Wine } from "lucide-react";

/** The icon of each aisle: in the food lists and the aisle select, and as the picture of a linked food that has none */
export const aisleIcons: Record<FoodAisle, LucideIcon> = {
  produce: Carrot,
  dairy: Milk,
  meat: Beef,
  fish: Fish,
  bakery: Croissant,
  pantry: Package,
  spices: Amphora,
  frozen: Snowflake,
  drinks: Wine,
  other: Shapes,
};
