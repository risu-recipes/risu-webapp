import type { FC } from "react";
import { copyCommunityRecipe } from "@/api/communities";
import { PageLoading } from "@/components/loading/pageLoading";
import { communityRecipePath } from "@/utils/recipeUtils/communityRecipe";
import { CommunityCookSession } from "./communityCookSession";
import { CommunityRecipeError } from "./communityRecipeError";
import { useCommunityRecipe } from "./useCommunityRecipe";

export const CommunityCook: FC = () => {
  const { serverKey, id, remote, recipe, error, isLoading, retry } = useCommunityRecipe();
  if (isLoading) return <PageLoading />;
  if (!recipe || !remote) return <CommunityRecipeError error={error} serverKey={serverKey} onRetry={retry} />;
  return <CommunityCookSession recipe={recipe} remote={remote} path={communityRecipePath(serverKey, id)} makeCopy={() => copyCommunityRecipe(serverKey, id)} />;
};
