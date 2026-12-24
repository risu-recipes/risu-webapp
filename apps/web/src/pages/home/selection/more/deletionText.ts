import type { TFunction } from "i18next";
import type { SelectionParts } from "../selectionParts";
import type { RecipeOverview } from "@/models/recipe";

/** What becomes of each of the selected recipes: one's own are gone for good, the saved ones only leave the saved ones, and the household's stay */
export function deletionText(t: TFunction<"selection">, { own, saved, household }: Pick<SelectionParts, "own" | "saved" | "household">): string {
  const about = (recipes: RecipeOverview[]) => ({ count: recipes.length, title: recipes[0]?.title, name: recipes[0]?.owner.displayName });
  return [
    own.length > 0 && t("delete.own", about(own)),
    saved.length > 0 && t("delete.saved", about(saved)),
    household.length > 0 && t("delete.household", about(household)),
  ].filter(Boolean).join(" ");
}
