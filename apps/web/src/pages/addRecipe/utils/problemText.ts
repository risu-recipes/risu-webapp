import type { TFunction } from "i18next";
import type { RecipeProblem } from "./validateRecipe";

/** What is wrong with an ingredient, for its own row: which part of it, without repeating which ingredient */
export function problemText({ key, path, max }: RecipeProblem, t: TFunction<["editor", "common"]>): string {
  if (key === "ingredientNameRequired") return t("editor:ingredients.nameMissing");
  const parts: Record<string, string> = { name: t("editor:ingredients.name"), unit: t("editor:ingredients.unit"), amount: t("editor:ingredients.amount"), info: t("editor:ingredients.note") };
  const field = parts[path.split(".").at(-1) ?? ""] ?? t("editor:ingredients.ingredient");
  return t(`editor:problems.${key}`, { field, max });
}
