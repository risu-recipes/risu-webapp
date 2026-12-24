import type { FC } from "react";
import type { Recipe } from "../../../models/recipe";
import { Button, toast } from "@heroui/react";
import { ShoppingCartPlus } from "lucide-react";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router";
import { useAuth } from "../../../contexts/authContext";
import { useShoppingList } from "../../../contexts/shoppingListContext";
import { useLoginPath } from "../../../hooks/useLoginPath";
import { getAddButtonState } from "../../shoppingList/utils/shoppingListUtils";

interface AddToShoppingListProps {
  recipe: Recipe;
  amountMultiplier: number;
}

export const AddToShoppingList: FC<AddToShoppingListProps> = ({
  recipe,
  amountMultiplier,
}) => {
  const { t } = useTranslation("recipe");
  const { user, userLoggedIn } = useAuth();
  const { list, addRecipe } = useShoppingList();
  const navigate = useNavigate();
  const loginPath = useLoginPath();
  const [isSaving, setIsSaving] = useState(false);

  const existing = useMemo(
    () => list?.recipes.find((group) => group.recipeId === recipe.id),
    [list, recipe.id]
  );

  const { label, isDisabled } = getAddButtonState({
    existing,
    amountMultiplier,
    userLoggedIn,
    isSaving,
  });

  const handlePress = async () => {
    if (!userLoggedIn || !user) {
      navigate(loginPath);
      return;
    }

    setIsSaving(true);
    const isSaved = await addRecipe(recipe.id, amountMultiplier);
    setIsSaving(false);
    if (isSaved) {
      toast.success(t("shoppingList.added"), {
        actionProps: {
          children: t("shoppingList.viewList"),
          onPress: () => navigate("/shopping-list"),
        },
      });
    }
  };

  return (
    <Button
      isIconOnly
      variant="outline"
      aria-label={label}
      onPress={handlePress}
      isDisabled={isDisabled}
      isPending={isSaving}
    >
      <ShoppingCartPlus />
    </Button>
  );
};
