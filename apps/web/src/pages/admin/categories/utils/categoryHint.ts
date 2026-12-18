import { i18n } from "../../../../i18n/i18n";

/** Second line of a category row: the recipe count. */
export function formatCategoryHint(count: number): string {
  return i18n.t("categories:hint.recipes", { count });
}
