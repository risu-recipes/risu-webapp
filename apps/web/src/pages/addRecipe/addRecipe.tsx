import type { FC } from "react";
import type { NewRecipeState } from "./deletedRecipe/deletedRecipe";
import type { RecipeDraft } from "@/models/recipe";
import { buttonVariants } from "@heroui/react";
import { Lock } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Link, useLocation, useParams, useSearchParams } from "react-router";
import { Content } from "@/components/layouts/content";
import { FormLoading } from "@/components/loading/formLoading";
import { PageLoading } from "@/components/loading/pageLoading";
import { PageHeader } from "@/components/navigation/pageHeader/pageHeader";
import { RecipeGate } from "@/components/recipe/recipeGate/recipeGate";
import { PageState } from "@/components/states/pageState/pageState";
import { useAuth } from "@/contexts/authContext";
import { currentLanguage } from "@/i18n/i18n";
import { getDefaultRecipe } from "@/models/recipe";
import { markSavedAs } from "@/utils/aiChat/chatStore";
import { canEditRecipe } from "@/utils/permissions";
import { recoverRecipe, takeOverDraft } from "@/utils/recipeUtils/recipeBackups";
import { DeletedRecipe } from "./deletedRecipe/deletedRecipe";
import { RecipeEditor } from "./recipeEditor/recipeEditor";
import { buildEditRecipe } from "./utils/editorRecipe";

/** `/edit/:id` history state: changes of an AI chat message to go on with, made from the version of `baseUpdatedAt` */
interface EditRecipeState {
  changed?: { messageId: string; recipe: RecipeDraft; baseUpdatedAt: string };
}

/** Loads the recipe or a blank one, and guards who may edit */
export const AddRecipe: FC = () => {
  const { id: recipeId } = useParams();
  const [searchParams] = useSearchParams();
  const { user, isLoading: isAuthLoading } = useAuth();
  const { draftId } = (useLocation().state ?? {}) as NewRecipeState;

  // The session may still need a login, so only the recipe's own wait shows the grey frame
  if (isAuthLoading) {
    return <PageLoading />;
  }

  if (!recipeId) {
    const initialRecipe = getDefaultRecipe(currentLanguage());
    const draft = user && draftId ? recoverRecipe(user.id, draftId) : undefined;
    // The key gives a fresh editor when the route changes to a new or other recipe
    return <RecipeEditor key="new" initialRecipe={initialRecipe} draft={draft && takeOverDraft(initialRecipe, draft)} draftId={draft && draftId} startInJson={searchParams.has("import")} />;
  }

  return <EditRecipe recipeId={recipeId} />;
};

const EditRecipe: FC<{ recipeId: string }> = ({ recipeId }) => {
  const { t } = useTranslation(["editor", "common"]);
  const { user } = useAuth();
  const { changed } = (useLocation().state ?? {}) as EditRecipeState;

  return (
    <RecipeGate
      id={recipeId}
      notFound={<DeletedRecipe recipeId={recipeId} />}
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
              draft={changed?.recipe}
              savedPictures={loaded}
              baseUpdatedAt={changed?.baseUpdatedAt ?? loaded.updatedAt}
              onSaved={changed && ((id) => markSavedAs(changed.messageId, id, user?.id))}
            />
          )
        : <NoAccess recipeId={recipeId} />}
    </RecipeGate>
  );
};

const NoAccess: FC<{ recipeId: string }> = ({ recipeId }) => {
  const { t } = useTranslation("editor");
  return (
    <PageState
      icon={Lock}
      title={t("noAccess.title")}
      actions={<Link to={`/recipe/${recipeId}`} className={buttonVariants({ variant: "primary" })}>{t("noAccess.backToRecipe")}</Link>}
    >
      {t("noAccess.description")}
    </PageState>
  );
};
