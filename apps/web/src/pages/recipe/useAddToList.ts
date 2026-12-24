import { toast } from "@heroui/react";
import { ShoppingCart } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router";
import { useShoppingList } from "@/contexts/shoppingListContext";
import { toastAction } from "@/utils/toastAction";

/** Puts a recipe on the shopping list and says so with a way there; a failure is told by the list itself. */
export function useAddToList(recipeId: string) {
  const { t } = useTranslation("recipe");
  const { addRecipe } = useShoppingList();
  const navigate = useNavigate();
  const [isAdding, setIsAdding] = useState(false);

  /** `ingredientIds` adds only those (what is missing at home) */
  const add = async (amountMultiplier: number, ingredientIds?: string[]) => {
    setIsAdding(true);
    const isAdded = await addRecipe(recipeId, amountMultiplier, ingredientIds);
    setIsAdding(false);
    if (!isAdded) return;
    toast.success(t("shoppingList.added"), {
      actionProps: toastAction(ShoppingCart, t("shoppingList.viewList"), () => navigate("/shopping-list")),
    });
  };

  return { add, isAdding };
}
