import type { FC } from "react";
import { useParams } from "react-router";
import { RecipeLoading } from "../../components/loading/recipeLoading";
import { RecipeGate } from "../../components/recipeGate/recipeGate";
import { RecipePage } from "./recipePage";
import { UnavailableRecipe } from "./unavailable/unavailableRecipe";

export const RecipeView: FC = () => {
  const { id = "" } = useParams();
  return (
    <RecipeGate id={id} loading={<RecipeLoading />} notFound={<UnavailableRecipe id={id} />}>
      {(recipe, { reload }) => <RecipePage recipe={recipe} onReload={reload} />}
    </RecipeGate>
  );
};
