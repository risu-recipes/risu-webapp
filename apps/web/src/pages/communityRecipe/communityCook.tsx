import type { FC } from "react";
import { PageLoading } from "@/components/loading/pageLoading";
import { communityProgressKey, communityRecipePath } from "@/utils/recipeUtils/communityRecipe";
import { CookSession } from "../cook/cookSession/cookSession";
import { CommunityRecipeError } from "./communityRecipeError";
import { useCommunityRecipe } from "./useCommunityRecipe";

/** `/communities/:key/recipe/:id/cook`: cook mode for a recipe of another server, with the progress of its page. */
export const CommunityCook: FC = () => {
  const { serverKey, id, remote, recipe, error, isLoading, retry } = useCommunityRecipe();
  if (isLoading) return <PageLoading />;
  if (!recipe || !remote) return <CommunityRecipeError error={error} serverKey={serverKey} onRetry={retry} />;
  return (
    <CookSession
      recipe={recipe}
      options={{
        closeTo: `${communityRecipePath(serverKey, id)}?tab=steps`,
        progressKey: communityProgressKey(serverKey, id),
        stepPictureUrls: remote.stepPictureUrls,
        canLogCooked: false,
      }}
    />
  );
};
