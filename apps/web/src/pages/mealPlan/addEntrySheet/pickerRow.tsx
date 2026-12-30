import type { DiscoverRecipe } from "@risu/shared/community";
import type { FC, ReactNode } from "react";
import type { PickedRecipe } from "../useEntryActions";
import { Button } from "@heroui/react";
import { isCommunityRecipe } from "@risu/shared/community";
import { RecipePhoto } from "@/components/recipe/recipePhoto/recipePhoto";
import { useCategories } from "@/hooks/useCategories";
import { discoverRecipePhoto } from "@/utils/recipeUtils/discoverRecipe";
import { withCategories } from "@/utils/recipeUtils/recipeCategories";

interface PickerRowProps {
  recipe: DiscoverRecipe;
  isDisabled: boolean;
  onPick: (picked: PickedRecipe) => void;
  /** Below the title */
  line: ReactNode;
  chip?: ReactNode;
}

export const PickerRow: FC<PickerRowProps> = ({ recipe, isDisabled, onPick, line, chip }) => {
  const { categories } = withCategories(useCategories())(recipe);
  return (
    <li className="list-row">
      <Button variant="ghost" fullWidth isDisabled={isDisabled} className="picker-row" onPress={() => onPick({ recipeId: recipe.id, ...(isCommunityRecipe(recipe) && { serverKey: recipe.server.key }) })}>
        <RecipePhoto {...discoverRecipePhoto(recipe)} categories={categories} className="rounded-control size-10 shrink-0" />
        {/* On a narrow phone the chip goes below the text, so the title keeps the whole width */}
        <span className="flex min-w-0 flex-1 items-center gap-3 max-[359px]:flex-col max-[359px]:items-start max-[359px]:gap-1">
          <span className="min-w-0 flex-1 max-[359px]:w-full">
            <span className="row-title block truncate">{recipe.title}</span>
            {line}
          </span>
          {chip}
        </span>
      </Button>
    </li>
  );
};
