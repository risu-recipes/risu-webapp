import type { FC } from "react";
import type { Ingredient, IngredientCategory } from "../../../models/recipe";
import { useTranslation } from "react-i18next";
import { generateId } from "../../../utils/idUtils";
import { moveAt, removeAt, replaceAt } from "../../../utils/listOps";
import { EditorGroup } from "../editorGroup/editorGroup";
import { handleRowEnter } from "../utils/editorInput";
import { NEW_INGREDIENT_AMOUNT } from "../utils/editorRecipe";
import { IngredientRow } from "./ingredientRow";

interface IngredientGroupProps {
  group: IngredientCategory;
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
      onNameChange={(name) => onChange({ ...group, name })}
      index={index}
      count={count}
      onMove={onMove}
      onRemove={onRemove}
      addLabel={t("ingredients.add")}
      onAdd={addIngredient}
    >
      {ingredients.map((ingredient, i) => (
        <IngredientRow
          key={ingredient.id || i}
          ingredient={ingredient}
          index={i}
          count={ingredients.length}
          onChange={(next) => setIngredients(replaceAt(ingredients, i, next))}
          onMove={(up) => setIngredients(moveAt(ingredients, i, up))}
          onRemove={() => setIngredients(removeAt(ingredients, i))}
          onEnter={(e) =>
            handleRowEnter(e, i === ingredients.length - 1, addIngredient)}
        />
      ))}
    </EditorGroup>
  );
};
