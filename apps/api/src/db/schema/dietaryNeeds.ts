import type { FoodContent } from "@risu/shared/foods/contents";
import { diets } from "@risu/shared/foods/contents";
import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";
import { user } from "./auth";

// For the user and their household only. No row means the person eats everything
export const dietaryNeeds = sqliteTable("dietary_needs", {
  userId: text("user_id")
    .primaryKey()
    .references(() => user.id, { onDelete: "cascade" }),
  diet: text("diet", { enum: diets }),
  avoids: text("avoids", { mode: "json" }).$type<FoodContent[]>().notNull(),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull(),
});
