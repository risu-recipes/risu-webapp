import type { AdminSource } from "@risu/shared/source";
import { i18n } from "@/i18n/i18n";
import { languageName } from "@/utils/languageName";

export const languageNames = (codes: string[]): string => codes.map(languageName).join(", ");

/** "669 recipes · English" */
export const recipesLine = ({ recipeCount, languages }: Pick<AdminSource, "recipeCount" | "languages">): string =>
  [i18n.t("sources:recipes", { count: recipeCount }), languageNames(languages)].filter(Boolean).join(" · ");
