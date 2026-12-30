import type { PicturePosition } from "@risu/shared/image";
import type { MealPlanEntry } from "@risu/shared/mealPlan";
import { addDays, isCalendarDate } from "@risu/shared/calendarDate";
import { rangeFits } from "@risu/shared/mealPlan";
import { weekStart } from "@/utils/dates/calendar";
import { scalingOf } from "@/utils/recipeUtils/ingredientAmount";
import { entryRecipeOf } from "./entryRecipe";

export type RangePreset = "restOfWeek" | "next7Days";

export interface PlannedRecipe {
  /** Of the recipe, or of the plan's copy */
  id: string;
  title: string;
  hasCover: boolean;
  coverThumbUrl: string | null;
  coverPosition: PicturePosition;
  imageVersion: number;
  categoryIds: string[];
  /** Where the shopping list starts: the entries' own servings, or the recipe's, added up. Without servings: how often */
  defaultServings: number;
  /** 0 when the recipe does not say how many it makes */
  recipeServings: number;
  /** Where it is planned, in date order */
  places: { date: string; slotId: string }[];
}

export function presetRange(preset: RangePreset, today: string): { from: string; to: string } {
  return preset === "restOfWeek" ? { from: today, to: addDays(weekStart(today), 6) } : { from: today, to: addDays(today, 6) };
}

/** Real dates, in order, within the API's maximum length */
export function isRangeValid(from: string, to: string): boolean {
  return isCalendarDate(from) && isCalendarDate(to) && from <= to && rangeFits({ from, to });
}

/** One row per recipe, by first date; texts and gone recipes have none */
export function plannedRecipes(entries: MealPlanEntry[]): PlannedRecipe[] {
  const rows = new Map<string, PlannedRecipe>();
  for (const entry of entries.toSorted((a, b) => a.date.localeCompare(b.date))) {
    const shown = entryRecipeOf(entry);
    if (!shown) continue;
    const { id, title, hasCover, coverThumbUrl, coverPosition, imageVersion, categoryIds, servings: recipeServings } = shown.recipe;
    const servings = entry.servings ?? scalingOf({ amount: recipeServings }).base;
    const row = rows.get(id);
    if (row) {
      row.defaultServings += servings;
      row.places.push({ date: entry.date, slotId: entry.slotId });
    } else {
      rows.set(id, {
        id,
        title,
        hasCover,
        coverThumbUrl,
        coverPosition,
        imageVersion,
        categoryIds,
        defaultServings: servings,
        recipeServings,
        places: [{ date: entry.date, slotId: entry.slotId }],
      });
    }
  }
  return [...rows.values()];
}

/** Only those changed from the default */
export function servingsOverrides(recipes: PlannedRecipe[], chosen: Record<string, number>): { recipeId: string; servings: number }[] {
  return recipes.flatMap(({ id, defaultServings }) => {
    const servings = chosen[id];
    return servings !== undefined && servings !== defaultServings ? [{ recipeId: id, servings }] : [];
  });
}
