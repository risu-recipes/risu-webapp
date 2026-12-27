import type { AppContext } from "../../context";
import type { Db } from "../../db/connection";
import { seedDefaultCategories } from "../categories/defaultCategories";
import { refreshRecipeFoods } from "../foods/recipeFoods";
import { seedDefaultLabels } from "../labels/defaultLabels";
import { appLocaleOf } from "./appLocale";
import { readSettings } from "./settings";

/** Returns how many recipes were matched */
export function completeDatabase({ db, config }: { db: Db; config: Pick<AppContext["config"], "defaults"> }): number {
  const locale = appLocaleOf(undefined, readSettings({ db, config }).defaultLanguage);
  seedDefaultCategories(db, locale);
  seedDefaultLabels(db, locale);
  // Rematch after a new food list, before requests
  return refreshRecipeFoods({ db });
}
