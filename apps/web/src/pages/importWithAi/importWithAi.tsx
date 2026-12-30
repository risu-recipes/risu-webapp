import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { getAi } from "@/api/ai";
import { SubPage } from "@/components/layouts/subPage/subPage";
import { FormLoading } from "@/components/loading/formLoading";
import { ErrorState } from "@/components/states/errorState/errorState";
import { useAsync } from "@/hooks/useAsync";
import { currentLanguage } from "@/i18n/i18n";
import { getDefaultRecipe } from "@/models/recipe";
import { RecipeEditor } from "../addRecipe/recipeEditor/recipeEditor";
import { AiImport } from "./aiImport";
import { OwnChat } from "./ownChat/ownChat";
import { useImportedRecipe } from "./useImportedRecipe";

/** History state of `/add-recipe/ai`: a link to read right away */
export interface ImportWithAiState {
  link?: string;
}

/** With a key on the server Risu asks the AI itself, else people use their own AI chat */
export const ImportWithAi: FC = () => {
  const { t } = useTranslation("ai");
  const { data: ai, error, retry, reload } = useAsync(getAi);
  const { imported, open } = useImportedRecipe();

  if (imported) return <RecipeEditor initialRecipe={getDefaultRecipe(currentLanguage())} draft={imported.recipe} cover={imported.cover} estimated={imported.estimated} />;
  if (error) return <ErrorState onRetry={retry} />;
  if (!ai) {
    return (
      <SubPage title={t("import.title")} pageFooter={false}>
        <FormLoading fields={2} isCard={false} />
      </SubPage>
    );
  }
  return ai.available ? <AiImport ai={ai} onRecipe={open} onAnswer={reload} /> : <OwnChat onRecipe={open} />;
};
