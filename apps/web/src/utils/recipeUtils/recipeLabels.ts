import type { Recipe } from "../../models/recipe";
import { i18n, intlLocale } from "../../i18n/i18n";
import { getTotalTime } from "./recipeHelpers";

export type DifficultyLevel = "easy" | "medium" | "hard";

/** Difficulty is stored as 1–5; the UI shows three levels. */
export function difficultyLevel(difficulty: number): DifficultyLevel {
  if (difficulty <= 2) return "easy";
  if (difficulty === 3) return "medium";
  return "hard";
}

/** The difficulty level in the app language, e.g. "Easy". */
export function difficultyLabel(difficulty: number): string {
  return i18n.t(`difficulty.${difficultyLevel(difficulty)}`);
}

/** Compact duration for cards and stat tiles, e.g. "35 min" or "2 h 30". */
export function formatDuration(seconds: number): string {
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return i18n.t("duration.minutes", { minutes });
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest
    ? i18n.t("duration.hoursMinutes", { hours, minutes: rest })
    : i18n.t("duration.hours", { hours });
}

/** The rating as "★ 4.5", or undefined for a recipe that isn't rated (0, null or missing). */
export function formatRating(rating?: number | null): string | undefined {
  if (!rating) return undefined;
  const value = new Intl.NumberFormat(intlLocale(), {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  }).format(rating);
  return `★ ${value}`;
}

/** The recipe facts shown in cards, rows and stat tiles, formatted as text. */
export function formatRecipeMeta(
  recipe: Pick<Recipe, "prepTime" | "cookingTime" | "difficulty" | "rating">
) {
  return {
    prep: formatDuration(recipe.prepTime),
    cook: formatDuration(recipe.cookingTime),
    total: formatDuration(getTotalTime(recipe)),
    level: difficultyLabel(recipe.difficulty),
    rating: formatRating(recipe.rating),
  };
}
