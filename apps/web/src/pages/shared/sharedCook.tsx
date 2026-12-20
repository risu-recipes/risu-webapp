import type { FC } from "react";
import { useParams } from "react-router";
import { ErrorState } from "../../components/errorState/errorState";
import { PageLoading } from "../../components/loading/pageLoading";
import { CookSession } from "../cook/cookSession/cookSession";
import { LinkGone } from "./linkGone";
import { useSharedRecipe } from "./useSharedRecipe";

/** `/s/:token/cook`: cook mode for a recipe someone shared with a link, with the progress of the shared page. */
export const SharedCook: FC = () => {
  const { token = "" } = useParams();
  const { recipe, shared, isLoading, error, retry } = useSharedRecipe(token);

  if (isLoading) return <PageLoading />;
  if (error === "gone") return <LinkGone />;
  if (error || !recipe || !shared) return <ErrorState onRetry={retry} />;

  return (
    <CookSession
      recipe={recipe}
      options={{
        closeTo: `/s/${token}?tab=steps`,
        progressKey: `shared:${token}`,
        stepPictureUrls: shared.stepPictureUrls,
        canLogCooked: false,
      }}
    />
  );
};
