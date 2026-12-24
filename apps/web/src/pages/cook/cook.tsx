import type { FC } from "react";
import { useParams } from "react-router";
import { RecipeGate } from "@/components/recipe/recipeGate/recipeGate";
import { CookSession } from "./cookSession/cookSession";

export const Cook: FC = () => {
  const { id = "" } = useParams();
  return <RecipeGate id={id}>{(recipe) => <CookSession recipe={recipe} />}</RecipeGate>;
};
