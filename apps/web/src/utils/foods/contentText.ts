import type { Diet, FoodContent } from "@risu/shared/foods/contents";
import type { DietaryNeeds } from "@risu/shared/foods/dietaryNeeds";
import { allergenContents, animalContents } from "@risu/shared/foods/contents";
import { i18n } from "@/i18n/i18n";
import { capitalized } from "../capitalized";
import { commaList } from "../lists";

/** What comes from animals first: it is what most diets are about */
const shownOrder = [...animalContents, ...allergenContents];

export const dietInText = (diet: Diet): string => i18n.t(`common:diets.${diet}`);
export const dietName = (diet: Diet): string => capitalized(dietInText(diet));

export const contentName = (content: FoodContent): string => capitalized(i18n.t(`common:foodContents.${content}`));

/** "meat, fish" */
export const contentsInText = (contents: readonly FoodContent[]): string => commaList(shownOrder.filter((content) => contents.includes(content)).map((content) => i18n.t(`common:foodContents.${content}`)));
/** "Meat, fish" */
export const contentsLine = (contents: readonly FoodContent[]): string => capitalized(contentsInText(contents));

/** "Vegetarian · no nuts, peanuts"; empty for someone who eats everything */
export function dietaryNeedsLine({ diet, avoids }: DietaryNeeds): string {
  return capitalized([
    ...(diet ? [dietInText(diet)] : []),
    ...(avoids.length > 0 ? [i18n.t("common:without", { contents: contentsInText(avoids) })] : []),
  ].join(" · "));
}
