import type { MealPlanSlot } from "@risu/shared/mealPlan";
import type { FC } from "react";
import type { DateRange } from "../utils/planRange";
import { Button, buttonVariants, Card } from "@heroui/react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { PhotoRowsLoading } from "../../../components/loading/photoRowsLoading";
import { ResponsiveDialog } from "../../../components/responsiveDialog/responsiveDialog";
import { presetRange } from "../utils/rangeToList";
import { ListResult } from "./listResult";
import { PlannedRecipeRow } from "./plannedRecipeRow";
import { RangeFields } from "./rangeFields";
import { useRangeToList } from "./useRangeToList";

interface AddToListSheetProps {
  initialRange: DateRange;
  today: string;
  slots: MealPlanSlot[];
  onClose: () => void;
}

/** Sheet to put the recipes planned in a range of days on the shopping list, with the servings to shop for. */
export const AddToListSheet: FC<AddToListSheetProps> = ({ initialRange, today, slots, onClose }) => {
  const { t } = useTranslation(["mealPlan", "common"]);
  const state = useRangeToList(initialRange);
  const { recipes, result } = state;

  return (
    <ResponsiveDialog isOpen onOpenChange={(isOpen) => !isOpen && onClose()} title={t("list.title")}>
      <ResponsiveDialog.Body className="flex flex-col gap-4">
        {result ? (
          <ListResult result={result} />
        ) : (
          <>
            <RangeFields from={state.from} to={state.to} isValid={state.isValid} onFrom={state.setFrom} onTo={state.setTo} onPreset={(preset) => state.setRange(presetRange(preset, today))} />
            <p className="section-label">{t("list.planned", { count: recipes.length })}</p>
            {state.isLoading ? (
              <PhotoRowsLoading count={3} bordered hasStepper />
            ) : state.error !== undefined ? (
              <Button variant="secondary" onPress={state.retry}>
                {t("common:actions.tryAgain")}
              </Button>
            ) : recipes.length === 0 ? (
              <p className="hint">{t("list.none")}</p>
            ) : (
              <>
                <Card className="list-card">
                  <ul aria-label={t("list.recipes")}>
                    {recipes.map((recipe) => (
                      <PlannedRecipeRow key={recipe.recipeId} recipe={recipe} slots={slots} servings={state.servingsOf(recipe.recipeId, recipe.defaultServings)} onServings={(servings) => state.setServings(recipe.recipeId, servings)} />
                    ))}
                  </ul>
                </Card>
                <p className="hint">{t("list.hint")}</p>
              </>
            )}
          </>
        )}
      </ResponsiveDialog.Body>
      <ResponsiveDialog.Footer>
        {result ? (
          <>
            <Button variant="tertiary" onPress={onClose}>
              {t("list.done")}
            </Button>
            <Link to="/shopping-list" className={buttonVariants({ variant: "primary" })}>
              {t("list.openList")}
            </Link>
          </>
        ) : (
          <Button fullWidth variant="primary" isDisabled={!state.isValid || recipes.length === 0} isPending={state.isPending} onPress={() => void state.submit()}>
            {t("list.add")}
          </Button>
        )}
      </ResponsiveDialog.Footer>
    </ResponsiveDialog>
  );
};
