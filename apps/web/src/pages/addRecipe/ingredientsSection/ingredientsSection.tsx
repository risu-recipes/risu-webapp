import type { IngredientCategory, RecipeDraft } from "../../../models/recipe";
import type { RecipePatch } from "../recipeEditor/useRecipeEditor";
import type { ListChange } from "../utils/useListEditing";
import { Button, Card, NumberField } from "@heroui/react";
import { Plus } from "lucide-react";
import { memo, useCallback } from "react";
import { useTranslation } from "react-i18next";
import { DecimalInput } from "../../../components/decimalInput/decimalInput";
import { SortableList } from "../../../components/sortableList/sortableList";
import { NUMBER_FIELD_FORMAT } from "../../../utils/numberUtils";
import { numberOrZero } from "../utils/editorInput";
import { useListEditing } from "../utils/useListEditing";
import { FoodsProvider } from "./foods/foodsContext";
import { IngredientGroup, newIngredient } from "./ingredientGroup";
import { UnitInput } from "./unitInput";

interface IngredientsSectionProps {
  ingredientCategories: IngredientCategory[];
  amountsTo: RecipeDraft["amountsTo"];
  language: string;
  onChange: (patch: RecipePatch) => void;
}

const newGroup = (): IngredientCategory => ({ name: "", ingredients: [newIngredient()] });

// The handlers change the groups as they are when the change applies, so they stay the same and an unchanged
// group (and its rows) skips rendering
export const IngredientsSection = memo(({
  ingredientCategories: groups,
  amountsTo,
  language,
  onChange,
}: IngredientsSectionProps) => {
  const { t } = useTranslation("editor");
  const setGroups: ListChange<IngredientCategory> = useCallback((change) => onChange((recipe) => ({ ingredientCategories: change(recipe.ingredientCategories) })), [onChange]);
  const groupEditing = useListEditing(setGroups, newGroup);

  return (
    <FoodsProvider language={language}>
      <Card>
        <Card.Header className="gap-2">
          <Card.Title>{t("ingredients.title")}</Card.Title>
          <div className="hint flex flex-wrap items-center gap-2">
            {t("ingredients.makes")}
            <NumberField
              formatOptions={NUMBER_FIELD_FORMAT}
              aria-label={t("ingredients.amountMade")}
              minValue={0}
              className="w-20"
              value={amountsTo.amount}
              onChange={(amount) =>
                onChange((recipe) => ({
                  amountsTo: {
                    ...recipe.amountsTo,
                    amount: numberOrZero(amount),
                  },
                }))}
            >
              <NumberField.Group>
                <DecimalInput />
              </NumberField.Group>
            </NumberField>
            <UnitInput
              label={t("ingredients.unitMade")}
              className="w-44"
              value={amountsTo.unit}
              onChange={(unit) =>
                onChange((recipe) => ({ amountsTo: { ...recipe.amountsTo, unit } }))}
              placeholder={t("ingredients.unitMadePlaceholder")}
            />
          </div>
        </Card.Header>
        <Card.Content className="flex flex-col gap-3">
          {/* Groups have no id of their own, so the position is the id: the rows keep their place while the data moves */}
          <SortableList
            items={groups}
            getId={(_group, index) => `group-${index}`}
            getName={(group, index) => group.name || t("groups.unnamed", { number: index + 1 })}
            onReorder={groupEditing.reorder}
            className="flex flex-col gap-3"
            renderItem={(group, index, handle) => (
              <IngredientGroup
                group={group}
                handle={handle}
                index={index}
                count={groups.length}
                handlers={groupEditing}
              />
            )}
          />
          <Button
            variant="outline"
            onPress={groupEditing.add}
          >
            <Plus />
            {t("ingredients.addGroup")}
          </Button>
        </Card.Content>
      </Card>
    </FoodsProvider>
  );
});
