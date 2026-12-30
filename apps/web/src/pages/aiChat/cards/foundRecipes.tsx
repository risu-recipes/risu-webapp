import type { Label } from "@risu/shared/label";
import type { RecipeSummary } from "@risu/shared/recipe";
import type { FC } from "react";
import { Card } from "@heroui/react";
import { RecipeCard } from "@/components/recipe/recipeCard/recipeCard";
import { useAuth } from "@/contexts/authContext";
import { useCategories } from "@/hooks/useCategories";
import { withCategories } from "@/utils/recipeUtils/recipeCategories";

const noLabels: Label[] = [];

export const FoundRecipes: FC<{ recipes: RecipeSummary[] }> = ({ recipes }) => {
  const viewerId = useAuth().user?.id;
  const addCategories = withCategories(useCategories());
  return (
    <Card className="gap-0 py-1">
      {recipes.map((recipe) => <RecipeCard key={recipe.id} recipe={addCategories(recipe)} labels={noLabels} viewerId={viewerId} view="list" />)}
    </Card>
  );
};
