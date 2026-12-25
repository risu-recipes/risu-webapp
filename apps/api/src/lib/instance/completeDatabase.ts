import type { AppContext } from "../../context";
import type { Db } from "../../db/connection";
import { seedDefaultCategories } from "../categories/defaultCategories";
import { refreshRecipeFoods } from "../foods/recipeFoods";
import { seedDefaultLabels } from "../labels/defaultLabels";
import { appLocaleOf } from "./appLocale";
import { readSettings } from "./settings";

/**
 * What a database needs after its migrations before the server runs on it: settings, the default categories and labels,
 * and ingredients matched to the foods of this version. Answers how many recipes were matched.
 */
export function completeDatabase({ db, config }: { db: Db; config: Pick<AppContext["config"], "defaults"> }): number {
  const locale = appLocaleOf(undefined, readSettings({ db, config }).defaultLanguage);
  seedDefaultCategories(db, locale);
  seedDefaultLabels(db, locale);
  // After an update with a new food list (the first time: recipes from before foods existed), before requests come in
  return refreshRecipeFoods({ db });
}
