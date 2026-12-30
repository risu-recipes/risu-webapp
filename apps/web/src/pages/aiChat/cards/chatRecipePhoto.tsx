import type { FC } from "react";
import type { RecipeDraft } from "@/models/recipe";
import type { AttachedRecipe } from "@/utils/aiChat/aiChat";
import { centredPosition } from "@risu/shared/image";
import { RecipePhoto } from "@/components/recipe/recipePhoto/recipePhoto";
import { useCategories } from "@/hooks/useCategories";

interface ChatRecipePhotoProps {
  content: RecipeDraft;
  /** A recipe the AI wrote has no photo */
  stored?: AttachedRecipe;
  className: string;
  iconClassName: string;
}

const noPhoto = { id: "", hasCover: false, coverPosition: centredPosition, imageVersion: 0 };

export const ChatRecipePhoto: FC<ChatRecipePhotoProps> = ({ content, stored = noPhoto, ...classNames }) => {
  const categories = useCategories().filter(({ id }) => content.categoryIds.includes(id));
  const { id, hasCover, coverPosition, imageVersion } = stored;
  return <RecipePhoto recipe={{ id, hasCover, coverPosition, imageVersion, title: content.title }} categories={categories} {...classNames} />;
};
