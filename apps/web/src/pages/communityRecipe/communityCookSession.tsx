import type { CommunityRecipe } from "@risu/shared/community";
import type { FC } from "react";
import type { Recipe } from "@/models/recipe";
import { useCommunityCopy } from "@/hooks/useCommunityCopy";
import { useCookedElsewhere } from "@/hooks/useCookedElsewhere";
import { communityProgressKey } from "@/utils/recipeUtils/communityRecipe";
import { CookSession } from "../cook/cookSession/cookSession";

interface CommunityCookSessionProps {
  recipe: Recipe;
  remote: CommunityRecipe;
  /** The recipe's page */
  path: string;
  makeCopy: Parameters<typeof useCommunityCopy>[1];
}

export const CommunityCookSession: FC<CommunityCookSessionProps> = ({ recipe, remote: { server, id, myCopyId, stepPictureUrls }, path, makeCopy }) => {
  const copy = useCommunityCopy(myCopyId, makeCopy);
  const logCooked = useCookedElsewhere(server.key, id);
  return <CookSession recipe={recipe} options={{ closeTo: `${path}?tab=steps`, progressKey: communityProgressKey(server.key, id), stepPictureUrls, elsewhere: { logCooked, copy } }} />;
};
