import type { FC } from "react";
import type { Recipe } from "@/models/recipe";
import { Button } from "@heroui/react";
import { ShoppingCartPlus } from "lucide-react";
import { useMemo } from "react";
import { useShoppingList } from "@/contexts/shoppingListContext";
import { getAddButtonState } from "@/utils/shopping/shoppingListUtils";
import { useAddToList } from "../useAddToList";

interface AddToShoppingListProps {
  recipe: Recipe;
  amountMultiplier: number;
}

export const AddToShoppingList: FC<AddToShoppingListProps> = ({
  recipe,
  amountMultiplier,
}) => {
  const { list } = useShoppingList();
  const { add, isAdding } = useAddToList(recipe.id);

  const existing = useMemo(
    () => list?.recipes.find((group) => group.recipeId === recipe.id),
    [list, recipe.id]
  );

  const { label, isDisabled } = getAddButtonState({
    existing,
    amountMultiplier,
    isSaving: isAdding,
  });

  return (
    <Button
      isIconOnly
      variant="outline"
      aria-label={label}
      onPress={() => void add(amountMultiplier)}
      isDisabled={isDisabled}
      isPending={isAdding}
    >
      <ShoppingCartPlus />
    </Button>
  );
};
