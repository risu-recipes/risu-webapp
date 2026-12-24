import type { FC } from "react";
import type { RecipeOverview } from "../../../models/recipe";
import { ToggleButton } from "@heroui/react";
import { Check } from "lucide-react";
import { RecipePhoto } from "../../../components/recipePhoto/recipePhoto";

interface RecipeToggleProps {
  recipe: RecipeOverview;
  isPicked: boolean;
  onToggle: () => void;
}

/** A recipe to pick: its picture, outlined and with a check while it is picked, and its title */
export const RecipeToggle: FC<RecipeToggleProps> = ({ recipe, isPicked, onToggle }) => (
  <ToggleButton className="recipe-toggle" aria-label={recipe.title} isSelected={isPicked} onChange={onToggle}>
    <span className="recipe-toggle__photo">
      <RecipePhoto recipe={recipe} categories={recipe.categories} className="aspect-4/3 w-full" iconClassName="size-6" />
      {isPicked && <span className="recipe-toggle__check" aria-hidden><Check /></span>}
    </span>
    <span className="recipe-toggle__title">{recipe.title}</span>
  </ToggleButton>
);
