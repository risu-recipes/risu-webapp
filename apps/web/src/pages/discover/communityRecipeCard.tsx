import type { CommunityRecipeSummary } from "@risu/shared/community";
import type { FC } from "react";
import type { RecipeView } from "@/hooks/useRecipeView";
import type { RecipeCategory } from "@/models/recipe";
import { Button } from "@heroui/react";
import { BookCheck, BookCopy, Waypoints } from "lucide-react";
import { useTranslation } from "react-i18next";
import { RecipeRow } from "@/components/recipe/recipeRow/recipeRow";
import { RecipeTile } from "@/components/recipe/recipeTile/recipeTile";
import { useCommunityCopy } from "@/hooks/useCommunityCopy";
import { communityRating } from "@/utils/recipeUtils/communityRating";
import { communityRecipePath } from "@/utils/recipeUtils/communityRecipe";
import { formatDuration } from "@/utils/recipeUtils/recipeFacts";
import { RatingFact } from "./ratingFact";

interface CommunityRecipeCardProps {
  view: RecipeView;
  recipe: CommunityRecipeSummary;
  categories: RecipeCategory[];
}

/** A recipe of another server as a card or a row: photo, time, the stars it has there and the name of its server, with a button that saves a copy, or opens the one the viewer has. */
export const CommunityRecipeCard: FC<CommunityRecipeCardProps> = ({ view, recipe, categories }) => {
  const { t } = useTranslation("communities");
  const copy = useCommunityCopy(recipe);
  const rating = communityRating(recipe.stars);
  const meta = [
    rating && { key: "rating", node: <RatingFact rating={rating} /> },
    {
      key: "server",
      node: (
        <>
          <Waypoints className="size-3.5 shrink-0" aria-hidden />
          <span className="truncate">{recipe.server.name}</span>
        </>
      ),
    },
  ].filter((part) => !!part);
  const Item = view === "cards" ? RecipeTile : RecipeRow;
  return (
    <Item
      recipe={{ id: recipe.id, title: recipe.title, hasCover: recipe.coverThumbUrl !== null, coverPosition: recipe.coverPosition, imageVersion: 0 }}
      elsewhere={{ path: communityRecipePath(recipe.server.key, recipe.id), coverUrl: recipe.coverThumbUrl }}
      categories={categories}
      time={recipe.totalTime > 0 ? formatDuration(recipe.totalTime) : undefined}
      meta={meta}
      action={(
        <Button
          isIconOnly
          size="sm"
          variant="secondary"
          className="photo-action"
          aria-label={t(copy.hasCopy ? "copy.openLabel" : "copy.label", { title: recipe.title })}
          isPending={copy.isPending}
          onPress={() => (copy.hasCopy ? copy.open() : void copy.save())}
        >
          {copy.hasCopy ? <BookCheck className="text-accent-ink" /> : <BookCopy />}
        </Button>
      )}
    />
  );
};
