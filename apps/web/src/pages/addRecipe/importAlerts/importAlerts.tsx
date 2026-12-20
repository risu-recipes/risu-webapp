import type { FC } from "react";
import type { RecipeCategory, RecipeDraft } from "../../../models/recipe";
import { Notice } from "../../../components/notice/notice";
import { getAllIngredients, getStepCount } from "../../../utils/recipeUtils/recipeHelpers";
import {
  buildImportSummary,
  buildMissingAmountWarning,
  findIngredientsWithoutAmount,
} from "../utils/importSummary";

interface ImportAlertsProps {
  /** The recipe as imported: the summary says what was read. */
  imported: RecipeDraft;
  /** The recipe being edited: the warning goes once every amount is filled. */
  recipe: RecipeDraft;
  allCategories: RecipeCategory[];
}

/** What an import brought into the editor, and what to check before saving. */
export const ImportAlerts: FC<ImportAlertsProps> = ({
  imported,
  recipe,
  allCategories,
}) => {
  const matched = allCategories.filter((c) => imported.categoryIds.includes(c.id));
  const missingAmounts = findIngredientsWithoutAmount(getAllIngredients(recipe));

  return (
    <>
      <Notice status="success">{buildImportSummary(getAllIngredients(imported).length, getStepCount(imported), matched)}</Notice>
      {missingAmounts.length > 0 && <Notice status="warning">{buildMissingAmountWarning(missingAmounts.map((i) => i.name))}</Notice>}
    </>
  );
};
