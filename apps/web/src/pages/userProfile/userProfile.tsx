import type { Label } from "@risu/shared/label";
import type { FC } from "react";
import { Button } from "@heroui/react";
import { useTranslation } from "react-i18next";
import { Navigate, useParams } from "react-router";
import { isApiRequestError } from "../../api/client";
import { ErrorState } from "../../components/errorState/errorState";
import { HeaderGridLoading } from "../../components/loading/headerGridLoading";
import { NotFound } from "../../components/notFound/notFound";
import { ProfileCollections } from "../../components/profileCollections/profileCollections";
import { SubPage } from "../../components/subPage/subPage";
import { useAuth } from "../../contexts/authContext";
import { useCategories } from "../../hooks/useCategories";
import { useLabels } from "../../hooks/useLabels";
import { profilePath } from "../../utils/profile/profilePath";
import { withCategories } from "../../utils/recipeUtils/recipeCategories";
import { RecipeCard } from "../home/recipeCard/recipeCard";
import { ProfileHeader } from "./profileHeader";
import { useUserProfile } from "./useUserProfile";

const NO_LABELS: Label[] = [];

const ProfileContent: FC<{ username: string }> = ({ username }) => {
  const { t } = useTranslation(["userProfile", "common"]);
  const { user } = useAuth();
  const addCategories = withCategories(useCategories());
  const { labels } = useLabels();
  const { profile, error, retry, recipes, hasMore, isLoadingMore, moreFailed, loadMore } = useUserProfile(username);

  if (error) return isApiRequestError(error) && error.status === 404 ? <NotFound /> : <ErrorState onRetry={retry} />;
  // An old link by id, or the username in other letter case: on to the profile's own address
  if (profile && profile.username !== username) return <Navigate to={profilePath(profile) ?? "/"} replace />;

  return (
    <SubPage title={profile ? t("common:handle", { username: profile.username }) : t("title")}>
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
            {moreFailed && <p className="text-danger px-1 text-sm">{t("loadFailed")}</p>}
            {hasMore && (
              <Button variant="secondary" fullWidth isPending={isLoadingMore} onPress={() => void loadMore()}>
                {t("loadMore")}
              </Button>
            )}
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
