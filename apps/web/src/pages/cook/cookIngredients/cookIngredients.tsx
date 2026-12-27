import type { FC } from "react";
import type { Recipe } from "@/models/recipe";
import { useTranslation } from "react-i18next";
import { ResponsiveDialog } from "@/components/dialogs/responsiveDialog/responsiveDialog";
import { IngredientList } from "@/pages/recipe/ingredientList/ingredientList";
import { ingredientGroupKey } from "@/utils/recipeUtils/ingredientGroupKey";

interface CookIngredientsProps {
  recipe: Recipe;
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
}

export const CookIngredients: FC<CookIngredientsProps> = ({ recipe, isOpen, onOpenChange }) => {
  const { t } = useTranslation("recipe");
  const categories = recipe.ingredientCategories;
  return (
    <ResponsiveDialog isOpen={isOpen} onOpenChange={onOpenChange} title={t("sections.ingredients")}>
      <ResponsiveDialog.Body className="flex flex-col gap-4 pb-6">
        {categories.map((category) => (
          <IngredientList
            key={ingredientGroupKey(category)}
            title={categories.length > 1 ? category.name : undefined}
            ingredients={category.ingredients}
          />
        ))}
      </ResponsiveDialog.Body>
    </ResponsiveDialog>
  );
};
