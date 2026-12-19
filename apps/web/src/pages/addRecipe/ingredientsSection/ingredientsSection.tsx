import type { FC } from "react";
import type { RecipeDraft } from "../../../models/recipe";
import { Button, Card, Input, NumberField, TextField } from "@heroui/react";
import { Plus } from "lucide-react";
import { useTranslation } from "react-i18next";
import { DecimalInput } from "../../../components/decimalInput/decimalInput";
import { SortableList } from "../../../components/sortableList/sortableList";
import { moveAt, moveTo, removeAt, replaceAt } from "../../../utils/listOps";
import { NUMBER_FIELD_FORMAT } from "../../../utils/numberUtils";
import { numberOrZero } from "../utils/editorInput";
import { IngredientGroup, newIngredient } from "./ingredientGroup";
import { UNIT_LIST_ID, UnitSuggestions } from "./unitSuggestions";

interface IngredientsSectionProps {
  recipe: RecipeDraft;
  onChange: (patch: Partial<RecipeDraft>) => void;
}

export const IngredientsSection: FC<IngredientsSectionProps> = ({
  recipe,
  onChange,
}) => {
  const { t } = useTranslation("editor");
  const groups = recipe.ingredientCategories;
  const setGroups = (ingredientCategories: typeof groups) =>
    onChange({ ingredientCategories });

  return (
    <Card>
      <UnitSuggestions />
      <Card.Header className="gap-2">
        <Card.Title>{t("ingredients.title")}</Card.Title>
        <div className="hint flex flex-wrap items-center gap-2">
          {t("ingredients.makes")}
          <NumberField
            formatOptions={NUMBER_FIELD_FORMAT}
            aria-label={t("ingredients.amountMade")}
            minValue={0}
            className="w-20"
            value={recipe.amountsTo.amount}
            onChange={(amount) =>
              onChange({
                amountsTo: {
                  ...recipe.amountsTo,
                  amount: numberOrZero(amount),
                },
              })}
          >
            <NumberField.Group>
              <DecimalInput />
            </NumberField.Group>
          </NumberField>
          <TextField
            aria-label={t("ingredients.unitMade")}
            className="w-36"
            value={recipe.amountsTo.unit}
            onChange={(unit) =>
              onChange({ amountsTo: { ...recipe.amountsTo, unit } })}
          >
            <Input list={UNIT_LIST_ID} placeholder={t("ingredients.unitMadePlaceholder")} />
          </TextField>
        </div>
      </Card.Header>
      <Card.Content className="flex flex-col gap-3">
        {/* Groups have no id of their own, so the position is the id: the rows keep their place while the data moves */}
        <SortableList
          items={groups}
          getId={(_group, index) => `group-${index}`}
          getName={(group, index) => group.name || t("groups.unnamed", { number: index + 1 })}
          onReorder={(from, to) => setGroups(moveTo(groups, from, to))}
          className="flex flex-col gap-3"
          renderItem={(group, index, handle) => (
            <IngredientGroup
              group={group}
              handle={handle}
              index={index}
              count={groups.length}
              onChange={(next) => setGroups(replaceAt(groups, index, next))}
              onMove={(up) => setGroups(moveAt(groups, index, up))}
              onRemove={() => setGroups(removeAt(groups, index))}
            />
          )}
        />
        <Button
          variant="outline"
          onPress={() =>
            setGroups([...groups, { name: "", ingredients: [newIngredient()] }])}
        >
          <Plus />
          {t("ingredients.addGroup")}
        </Button>
      </Card.Content>
    </Card>
  );
};
