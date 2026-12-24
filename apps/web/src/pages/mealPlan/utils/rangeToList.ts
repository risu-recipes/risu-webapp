import type { PicturePosition } from "@risu/shared/image";
import type { MealPlanEntry } from "@risu/shared/mealPlan";
import { addDays, isCalendarDate } from "@risu/shared/calendarDate";
import { rangeFits } from "@risu/shared/mealPlan";
import { weekStart } from "@/utils/dates/calendar";

export type RangePreset = "restOfWeek" | "next7Days";

export interface PlannedRecipe {
  recipeId: string;
  title: string;
  hasCover: boolean;
  coverPosition: PicturePosition;
  imageVersion: number;
  categoryIds: string[];
  /** The servings the shopping list starts at: the entries' own, or the recipe's, added up */
  defaultServings: number;
  /** Whether the recipe says how many it makes; without it there is nothing to scale and its amounts go on the list as written */
  hasServings: boolean;
  /** Where it is planned, in date order */
  places: { date: string; slotId: string }[];
}

export function presetRange(preset: RangePreset, today: string): { from: string; to: string } {
  return preset === "restOfWeek" ? { from: today, to: addDays(weekStart(today), 6) } : { from: today, to: addDays(today, 6) };
}

/** Whether the two dates make a range the API takes: real dates, in order, not longer than it allows */
export function isRangeValid(from: string, to: string): boolean {
  return isCalendarDate(from) && isCalendarDate(to) && from <= to && rangeFits({ from, to });
}

/** The recipes planned in the entries (a recipe planned twice is one row), in the order of their first date; texts and recipes that are gone have no row */
export function plannedRecipes(entries: MealPlanEntry[]): PlannedRecipe[] {
  const rows = new Map<string, PlannedRecipe>();
  for (const entry of entries.toSorted((a, b) => a.date.localeCompare(b.date))) {
    if (!entry.recipeId || !entry.recipe) continue;
    const servings = entry.servings ?? entry.recipe.servings;
    const row = rows.get(entry.recipeId);
    if (row) {
      row.defaultServings += servings;
      row.places.push({ date: entry.date, slotId: entry.slotId });
    } else {
      rows.set(entry.recipeId, {
        recipeId: entry.recipeId,
        title: entry.title,
        hasCover: entry.recipe.hasCover,
        coverPosition: entry.recipe.coverPosition,
        imageVersion: entry.recipe.imageVersion,
        categoryIds: entry.recipe.categoryIds,
        defaultServings: servings,
        hasServings: entry.recipe.servings > 0,
        places: [{ date: entry.date, slotId: entry.slotId }],
      });
    }
  }
  return [...rows.values()];
}

/** The servings to send: only the recipes whose servings were changed from the default */
export function servingsOverrides(recipes: PlannedRecipe[], chosen: Record<string, number>): { recipeId: string; servings: number }[] {
  return recipes.flatMap(({ recipeId, defaultServings }) => {
    const servings = chosen[recipeId];
    return servings !== undefined && servings !== defaultServings ? [{ recipeId, servings }] : [];
  });
}
