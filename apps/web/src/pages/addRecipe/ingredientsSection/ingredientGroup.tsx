import type { ReactNode } from "react";
import type { Ingredient, IngredientCategory } from "../../../models/recipe";
import type { ListChange, ListEditing } from "../utils/useListEditing";
import { memo, useCallback } from "react";
import { useTranslation } from "react-i18next";
import { SortableList } from "../../../components/sortableList/sortableList";
import { generateId } from "../../../utils/idUtils";
import { EditorGroup } from "../editorGroup/editorGroup";
import { NEW_INGREDIENT_AMOUNT } from "../utils/editorRecipe";
import { useListEditing } from "../utils/useListEditing";
import { IngredientRow } from "./ingredientRow";

interface IngredientGroupProps {
  group: IngredientCategory;
  /** The drag handle that moves the group */
  handle: ReactNode;
  index: number;
  count: number;
  /** The groups' handlers, the same for every group */
  handlers: Pick<ListEditing<IngredientCategory>, "update" | "move" | "remove">;
}

export const newIngredient = (): Ingredient => ({
  id: generateId(),
  name: "",
  amount: NEW_INGREDIENT_AMOUNT,
  unit: "",
});

export const IngredientGroup = memo(({ group, handle, index, count, handlers: { update, move, remove } }: IngredientGroupProps) => {
  const { t } = useTranslation("editor");
  const { ingredients } = group;
  const setIngredients: ListChange<Ingredient> = useCallback((change) =>
    update(index, (current) => ({ ...current, ingredients: change(current.ingredients) })), [update, index]);
  const rows = useListEditing(setIngredients, newIngredient, ingredients.length);

  return (
    <EditorGroup
      name={group.name}
      handle={handle}
      onNameChange={(name) => update(index, (current) => ({ ...current, name }))}
      index={index}
      count={count}
      onMove={(up) => move(index, up)}
      onRemove={() => remove(index)}
      addLabel={t("ingredients.add")}
      onAdd={rows.add}
    >
      <SortableList
        items={ingredients}
        getId={(ingredient, i) => ingredient.id || `row-${i}`}
        getName={(ingredient, i) => ingredient.name || t("ingredients.rowUnnamed", { number: i + 1 })}
        onReorder={rows.reorder}
        className="flex flex-col gap-2"
        renderItem={(ingredient, i, rowHandle) => (
          <IngredientRow ingredient={ingredient} handle={rowHandle} index={i} count={ingredients.length} handlers={rows} />
        )}
      />
    </EditorGroup>
  );
});
