import type { TFunction } from "i18next";
import type { ServingSuggestion } from "./cardModel";

/** Servings in whole numbers and halves: "½", "1½", "2" (the same in English and German) */
export function formatServings(servings: number): string {
  const whole = Math.floor(servings);
  const half = servings - whole >= 0.5 ? "½" : "";
  return whole === 0 && half ? half : `${whole}${half}`;
}

/** "For you: 1½ servings", or with the recipe's own word as written: "For you: 2 Burritos" */
export function suggestionText(t: TFunction<"recipe">, { servings, unit }: Pick<ServingSuggestion, "servings" | "unit">): string {
  const amount = unit
    ? t("nutrition.unitAmount", { servings: formatServings(servings), unit })
    : t("nutrition.servingsAmount", { count: Math.max(servings, 1), servings: formatServings(servings) });
  return t("nutrition.suggestion", { amount });
}
