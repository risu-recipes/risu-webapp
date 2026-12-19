import type { FC, ReactNode } from "react";
import type { Ingredient, IngredientCategory } from "../../../models/recipe";
import { useTranslation } from "react-i18next";
import { SortableList } from "../../../components/sortableList/sortableList";
import { generateId } from "../../../utils/idUtils";
import { moveAt, moveTo, removeAt, replaceAt } from "../../../utils/listOps";
import { EditorGroup } from "../editorGroup/editorGroup";
import { handleRowEnter } from "../utils/editorInput";
import { NEW_INGREDIENT_AMOUNT } from "../utils/editorRecipe";
import { IngredientRow } from "./ingredientRow";

interface IngredientGroupProps {
  group: IngredientCategory;
  /** The drag handle that moves the group */
  handle: ReactNode;
  index: number;
  count: number;
  onChange: (group: IngredientCategory) => void;
  onMove: (up: boolean) => void;
  onRemove: () => void;
}

export const newIngredient = (): Ingredient => ({
  id: generateId(),
  name: "",
  amount: NEW_INGREDIENT_AMOUNT,
  unit: "",
});

export const IngredientGroup: FC<IngredientGroupProps> = ({
  group,
  handle,
  index,
  count,
  onChange,
  onMove,
  onRemove,
}) => {
  const { t } = useTranslation("editor");
  const { ingredients } = group;
  const setIngredients = (next: Ingredient[]) =>
    onChange({ ...group, ingredients: next });
  const addIngredient = () => setIngredients([...ingredients, newIngredient()]);

  return (
    <EditorGroup
      name={group.name}
      handle={handle}
      onNameChange={(name) => onChange({ ...group, name })}
      index={index}
      count={count}
      onMove={onMove}
      onRemove={onRemove}
      addLabel={t("ingredients.add")}
      onAdd={addIngredient}
    >
      <SortableList
        items={ingredients}
        getId={(ingredient, i) => ingredient.id || `row-${i}`}
        getName={(ingredient, i) => ingredient.name || t("ingredients.rowUnnamed", { number: i + 1 })}
        onReorder={(from, to) => setIngredients(moveTo(ingredients, from, to))}
        className="flex flex-col gap-2"
        renderItem={(ingredient, i, rowHandle) => (
          <IngredientRow
            ingredient={ingredient}
            handle={rowHandle}
            index={i}
            count={ingredients.length}
            onChange={(next) => setIngredients(replaceAt(ingredients, i, next))}
            onMove={(up) => setIngredients(moveAt(ingredients, i, up))}
            onRemove={() => setIngredients(removeAt(ingredients, i))}
            onEnter={(e) =>
              handleRowEnter(e, i === ingredients.length - 1, addIngredient)}
          />
        )}
      />
    </EditorGroup>
  );
};
