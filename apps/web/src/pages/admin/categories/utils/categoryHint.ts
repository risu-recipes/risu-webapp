import { i18n } from "@/i18n/i18n";

export function formatCategoryHint(count: number): string {
  return i18n.t("categories:hint.recipes", { count });
}
