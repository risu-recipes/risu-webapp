import type { Label } from "@risu/shared/label";
import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { Navigate, useParams } from "react-router";
import { isApiRequestError } from "@/api/client";
import { SubPage } from "@/components/layouts/subPage/subPage";
import { LoadMore } from "@/components/lists/loadMore/loadMore";
import { HeaderGridLoading } from "@/components/loading/headerGridLoading";
import { RecipeCard } from "@/components/recipe/recipeCard/recipeCard";
import { ErrorState } from "@/components/states/errorState/errorState";
import { NotFound } from "@/components/states/notFound/notFound";
import { useAuth } from "@/contexts/authContext";
import { useCategories } from "@/hooks/useCategories";
import { useLabels } from "@/hooks/useLabels";
import { profilePath } from "@/utils/profile/profilePath";
import { withCategories } from "@/utils/recipeUtils/recipeCategories";
import { ProfileCollections } from "./profileCollections";
import { ProfileHeader } from "./profileHeader";
import { ProfileMenu } from "./profileMenu";
import { useUserProfile } from "./useUserProfile";

const NO_LABELS: Label[] = [];

const ProfileContent: FC<{ username: string }> = ({ username }) => {
  const { t } = useTranslation(["userProfile", "common"]);
  const { user } = useAuth();
  const addCategories = withCategories(useCategories());
  const { labels } = useLabels();
  const { profile, error, retry, recipes, hasMore, isLoadingMore, loadMore } = useUserProfile(username);

  if (error) return isApiRequestError(error) && error.status === 404 ? <NotFound /> : <ErrorState onRetry={retry} />;
  // The username in other letter case: on to the profile's own address
  if (profile && profile.username !== username) return <Navigate to={profilePath(profile) ?? "/"} replace />;

  return (
    <SubPage title={profile ? t("common:handle", { username: profile.username }) : t("title")} headerEnd={profile && user && user.id !== profile.id && <ProfileMenu profile={profile} />}>
      {!profile ? (
        <HeaderGridLoading variant="profile" />
      ) : (
        <>
          <ProfileHeader profile={profile} />
          <section className="flex flex-col gap-3">
            <p className="section-label px-1">{t("recipes")}</p>
            {recipes.length === 0 ? (
              <p className="hint px-1">{t("empty")}</p>
            ) : (
              <div className="grid grid-cols-2 gap-x-3 gap-y-3.5 sm:grid-cols-3">
                {recipes.map((recipe) => (
                  // The cards would all say "by <this person>", so none names the owner
                  <RecipeCard key={recipe.id} recipe={addCategories(recipe)} labels={user ? labels : NO_LABELS} viewerId={user?.id} hideOwner />
                ))}
              </div>
            )}
            <LoadMore hasMore={hasMore} isLoading={isLoadingMore} onLoadMore={() => void loadMore()} />
          </section>
          <ProfileCollections ownerId={profile.id} />
        </>
      )}
    </SubPage>
  );
};

/** `/u/:username`: the public profile of a user with their public recipes. */
export const UserProfilePage: FC = () => {
  const { username = "" } = useParams();
  return <ProfileContent key={username} username={username} />;
};
