import type { CommunityRecipe } from "@risu/shared/community";
import type { FC } from "react";
import type { Recipe } from "@/models/recipe";
import { isSourceKey } from "@risu/shared/source";
import { copyCommunityRecipe } from "@/api/communities";
import { RecipeLoading } from "@/components/loading/recipeLoading";
import { useCommunityCopy } from "@/hooks/useCommunityCopy";
import { communityRecipePath } from "@/utils/recipeUtils/communityRecipe";
import { CommunityRecipeError } from "./communityRecipeError";
import { CommunityRecipePage } from "./communityRecipePage";
import { useCommunityRecipe } from "./useCommunityRecipe";

const LoadedRecipe: FC<{ recipe: Recipe; remote: CommunityRecipe }> = ({ recipe, remote }) => {
  const { server, id } = remote;
  const copy = useCommunityCopy(remote.myCopyId, () => copyCommunityRecipe(server.key, id));
  return <CommunityRecipePage recipe={recipe} remote={remote} copy={copy} cookPath={`${communityRecipePath(server.key, id)}/cook`} canReport={!isSourceKey(server.key)} />;
};

/** Text and pictures come through this server while it is open */
export const CommunityRecipeRoute: FC = () => {
  const { serverKey, remote, recipe, error, isLoading, retry } = useCommunityRecipe();
  if (isLoading) return <RecipeLoading />;
  if (!recipe || !remote) return <CommunityRecipeError error={error} serverKey={serverKey} onRetry={retry} />;
  return <LoadedRecipe key={`${serverKey}/${remote.id}`} recipe={recipe} remote={remote} />;
};
