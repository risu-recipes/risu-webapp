import type { FC } from "react";
import type { RecipeCategory, RecipeDraft } from "../../../models/recipe";
import { Alert } from "@heroui/react";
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
      <Alert status="success">
        <Alert.Indicator />
        <Alert.Content>
          <Alert.Description>
            {buildImportSummary(
              getAllIngredients(imported).length,
              getStepCount(imported),
              matched
            )}
          </Alert.Description>
        </Alert.Content>
      </Alert>
      {missingAmounts.length > 0 && (
        <Alert status="warning">
          <Alert.Indicator />
          <Alert.Content>
            <Alert.Description>
              {buildMissingAmountWarning(missingAmounts.map((i) => i.name))}
            </Alert.Description>
          </Alert.Content>
        </Alert>
      )}
    </>
  );
};
