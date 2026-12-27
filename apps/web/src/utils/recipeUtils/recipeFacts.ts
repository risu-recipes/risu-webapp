import type { DifficultyLevel } from "@risu/shared/recipe";
import type { Recipe } from "@/models/recipe";
import { difficultyRanges } from "@risu/shared/recipe";
import { i18n, intlLocale } from "@/i18n/i18n";
import { getTotalTime } from "./recipeHelpers";

/** Difficulty is stored as 1–5; the UI shows three levels. */
export function difficultyLevel(difficulty: number): DifficultyLevel {
  if (difficulty <= difficultyRanges.easy.to) return "easy";
  if (difficulty <= difficultyRanges.medium.to) return "medium";
  return "hard";
}

/** The difficulty level in the app language, e.g. "Easy". */
export function difficultyLabel(difficulty: number): string {
  return i18n.t(`difficulty.${difficultyLevel(difficulty)}`);
}

/** Compact duration for cards and stat tiles, e.g. "35 min" or "2 h 30"; anything above 0 is at least "1 min". */
export function formatDuration(seconds: number): string {
  const minutes = seconds > 0 ? Math.max(1, Math.round(seconds / 60)) : 0;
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

/** A duration, or undefined for 0 (not filled in). */
export function formatSetDuration(seconds: number): string | undefined {
  return seconds > 0 ? formatDuration(seconds) : undefined;
}

/** The recipe facts shown in cards, rows and stat tiles, formatted as text; undefined where the recipe leaves them unset (0). */
export function formatRecipeMeta(
  recipe: Pick<Recipe, "prepTime" | "cookingTime" | "difficulty" | "rating">
) {
  return {
    prep: formatSetDuration(recipe.prepTime),
    cook: formatSetDuration(recipe.cookingTime),
    total: formatSetDuration(getTotalTime(recipe)),
    level: recipe.difficulty > 0 ? difficultyLabel(recipe.difficulty) : undefined,
    rating: formatRating(recipe.rating),
  };
}
