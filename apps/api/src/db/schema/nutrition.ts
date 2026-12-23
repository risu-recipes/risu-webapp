import { activityLevels, nutritionFormulas, nutritionGoals } from "@risu/shared/nutrition/profile";
import { integer, real, sqliteTable, text } from "drizzle-orm/sqlite-core";
import { user } from "./auth";

// A person's daily needs, visible to them alone; the body fields are null when they gave their own number
export const nutritionProfiles = sqliteTable("nutrition_profiles", {
  userId: text("user_id")
    .primaryKey()
    .references(() => user.id, { onDelete: "cascade" }),
  formula: text("formula", { enum: nutritionFormulas }),
  birthYear: integer("birth_year"),
  heightCm: integer("height_cm"),
  weightKg: real("weight_kg"),
  activity: text("activity", { enum: activityLevels }),
  goal: text("goal", { enum: nutritionGoals }),
  ownKcal: integer("own_kcal"),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull(),
});
