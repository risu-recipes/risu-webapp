import type { FC } from "react";
import { buttonVariants } from "@heroui/react";
import { Lock } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Link, useParams, useSearchParams } from "react-router";
import { Content } from "../../components/layouts/content";
import { FormLoading } from "../../components/loading/formLoading";
import { PageLoading } from "../../components/loading/pageLoading";
import { PageHeader } from "../../components/pageHeader/pageHeader";
import { PageState } from "../../components/pageState/pageState";
import { RecipeGate } from "../../components/recipeGate/recipeGate";
import { useAuth } from "../../contexts/authContext";
import { currentLanguage } from "../../i18n/i18n";
import { getDefaultRecipe } from "../../models/recipe";
import { canEditRecipe } from "../../utils/permissions";
import { RecipeEditor } from "./recipeEditor/recipeEditor";
import { buildEditRecipe } from "./utils/editorRecipe";

/** Loads what the editor starts from (the recipe to edit, or a blank one) and guards who may edit. */
export const AddRecipe: FC = () => {
  const { id: recipeId } = useParams();
  const [searchParams] = useSearchParams();
  const { isLoading: isAuthLoading } = useAuth();

  // The session may still turn out to need a login, so only the recipe's own wait shows the editor's frame in grey
  if (isAuthLoading) {
    return <PageLoading />;
  }

  if (!recipeId) {
    // The key starts a fresh editor when the route changes from editing a recipe to a new one (or another recipe)
    return <RecipeEditor key="new" initialRecipe={getDefaultRecipe(currentLanguage())} startInJson={searchParams.has("import")} />;
  }

  return <EditRecipe recipeId={recipeId} />;
};

const EditRecipe: FC<{ recipeId: string }> = ({ recipeId }) => {
  const { t } = useTranslation(["editor", "common"]);
  const { user } = useAuth();

  return (
    <RecipeGate
      id={recipeId}
      loading={(
        <>
          <PageHeader title={t("page.editTitle")} backTo={`/recipe/${recipeId}`} />
          <Content narrow>
            <FormLoading fields={5} />
          </Content>
        </>
      )}
    >
      {(loaded) => canEditRecipe(loaded, user)
        ? (
            <RecipeEditor
              key={recipeId}
              recipeId={recipeId}
              initialRecipe={buildEditRecipe(loaded)}
              saved={loaded}
              baseUpdatedAt={loaded.updatedAt}
            />
          )
        : <NoAccess recipeId={recipeId} />}
    </RecipeGate>
  );
};

const NoAccess: FC<{ recipeId: string }> = ({ recipeId }) => {
  const { t } = useTranslation(["editor", "common"]);
  const { user } = useAuth();
  return (
    <PageState
      icon={Lock}
      title={t("noAccess.title")}
      actions={(
        <>
          {!user && (
            <Link to="/login" className={buttonVariants({ variant: "primary" })}>
              {t("common:actions.logIn")}
            </Link>
          )}
          <Link
            to={`/recipe/${recipeId}`}
            className={buttonVariants({ variant: user ? "primary" : "secondary" })}
          >
            {t("noAccess.backToRecipe")}
          </Link>
        </>
      )}
    >
      {user
        ? t("noAccess.description")
        : t("noAccess.descriptionLoggedOut")}
    </PageState>
  );
};
