import type { Ingredient } from "../../../models/recipe";
import { generateId } from "../../../utils/idUtils";
import { NEW_INGREDIENT_AMOUNT } from "./editorRecipe";

export const newIngredient = (): Ingredient => ({
  id: generateId(),
  name: "",
  amount: NEW_INGREDIENT_AMOUNT,
  unit: "",
});
