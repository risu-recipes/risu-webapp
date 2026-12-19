import type { FC } from "react";
import type { Recipe } from "../../../models/recipe";
import { useTranslation } from "react-i18next";
import { ResponsiveDialog } from "../../../components/responsiveDialog/responsiveDialog";
import { IngredientList } from "../../recipe/ingredientList/ingredientList";

interface CookIngredientsProps {
  recipe: Recipe;
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
}

/** All ingredients at the chosen servings, for steps that do not list what they need. */
export const CookIngredients: FC<CookIngredientsProps> = ({ recipe, isOpen, onOpenChange }) => {
  const { t } = useTranslation("recipe");
  const categories = recipe.ingredientCategories;
  return (
    <ResponsiveDialog isOpen={isOpen} onOpenChange={onOpenChange} title={t("sections.ingredients")}>
      <ResponsiveDialog.Body className="flex flex-col gap-4 pb-6">
        {categories.map((category) => (
          <IngredientList
            key={category.name}
            title={categories.length > 1 ? category.name : undefined}
            ingredients={category.ingredients}
          />
        ))}
      </ResponsiveDialog.Body>
    </ResponsiveDialog>
  );
};
