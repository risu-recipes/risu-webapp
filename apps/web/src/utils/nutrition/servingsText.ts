import type { TFunction } from "i18next";
import type { ServingSuggestion } from "./cardModel";
import { formatWhole } from "../numberUtils";

/** Servings in whole numbers and halves: "½", "1½", "2" (the same in English and German) */
export function formatServings(servings: number): string {
  const whole = Math.floor(servings);
  const half = servings - whole >= 0.5 ? "½" : "";
  return whole === 0 && half ? half : `${whole}${half}`;
}

/**
 * "Suggested: 1½ servings", or with the recipe's own word as written: "Suggested: 2 Burritos". For a light dish: "A light
 * dish: about 15 kcal a serving" ("each" with the recipe's own word).
 */
export function suggestionText(t: TFunction<"recipe">, suggestion: ServingSuggestion): string {
  if (suggestion.kind === "light") return t(suggestion.unit ? "nutrition.lightEach" : "nutrition.lightServing", { kcal: formatWhole(suggestion.kcal) });
  const { servings, unit } = suggestion;
  const amount = unit
    ? t("nutrition.unitAmount", { servings: formatServings(servings), unit })
    : t("nutrition.servingsAmount", { count: Math.max(servings, 1), servings: formatServings(servings) });
  return t("nutrition.suggestion", { amount });
}
