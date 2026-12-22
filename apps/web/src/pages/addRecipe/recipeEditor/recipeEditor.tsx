import type { FC } from "react";
import type { RecipeDraft } from "../../../models/recipe";
import type { SavedPictures } from "./useRecipeEditor";
import { Button, Card, Form, Label, TextArea, TextField } from "@heroui/react";
import { ArrowLeft, Eye, Import, X } from "lucide-react";
import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { ActionFooter } from "../../../components/actionFooter/actionFooter";
import { Content } from "../../../components/layouts/content";
import { PageHeader } from "../../../components/pageHeader/pageHeader";
import { useBack } from "../../../hooks/useBack";
import { BasicsSection } from "../basicsSection/basicsSection";
import { ConflictDialog } from "../conflictDialog/conflictDialog";
import { DiscardDialog } from "../discardDialog/discardDialog";
import { ImportAlerts } from "../importAlerts/importAlerts";
import { IngredientsSection } from "../ingredientsSection/ingredientsSection";
import { JsonView } from "../jsonView/jsonView";
import { PhotoSection } from "../photoSection/photoSection";
import { ProblemsAlert } from "../problemsAlert/problemsAlert";
import { RestoreRecipe } from "../restoreRecipe/restoreRecipe";
import { SourcesSection } from "../sourcesSection/sourcesSection";
import { useIngredientNames } from "../stepsSection/stepIngredientLinks";
import { StepsSection } from "../stepsSection/stepsSection";
import { TimesSection } from "../timesSection/timesSection";
import { titleProblem } from "../utils/validateRecipe";
import { noPictures, useRecipeEditor } from "./useRecipeEditor";

const FORM_ID = "recipe-form";

interface RecipeEditorProps {
  /** Set when editing an existing recipe. */
  recipeId?: string;
  /** Read once; the editor owns the state from then on. */
  initialRecipe: RecipeDraft;
  /** The saved recipe's cover and step pictures; a new recipe has none. */
  saved?: SavedPictures;
  /** The `updatedAt` of the recipe being edited, so saving cannot overwrite a newer version. */
  baseUpdatedAt?: string;
  /** Opens in the JSON view, to import a recipe. */
  startInJson?: boolean;
}

export const RecipeEditor: FC<RecipeEditorProps> = ({ recipeId, initialRecipe, saved = noPictures, baseUpdatedAt, startInJson }) => {
  const { t } = useTranslation("editor");
  const editor = useRecipeEditor({ recipeId, initialRecipe, saved, baseUpdatedAt, startInJson });
  const { recipe, update, photo, json, problems } = editor;
  const isJsonView = json !== null;
  const titleError = titleProblem(problems) ? t("problems.titleRequired") : undefined;
  // Each section gets only its fields and stable values, so a key press renders just the part that changed
  const { allCategories } = editor;
  const coverCategories = useMemo(() => allCategories.filter((c) => recipe.categoryIds.includes(c.id)), [allCategories, recipe.categoryIds]);
  const ingredientNames = useIngredientNames(recipe.ingredientCategories);

  // With unsaved changes the leave guard holds this and asks first, as for any other way out
  const close = useBack(recipeId ? `/recipe/${recipeId}` : "/");
  // Opened from the form, the JSON view goes back to it; opened as the import page, it leaves like the close button
  const leaveJson = editor.isJsonEntry || !startInJson ? editor.hideJson : close;

  return (
    <>
      <PageHeader
        title={isJsonView ? t("page.importTitle") : recipeId ? t("page.editTitle") : t("page.newTitle")}
        backIcon={isJsonView ? <ArrowLeft /> : <X />}
        backLabel={isJsonView ? t("page.backToForm") : t("page.close")}
        onBack={isJsonView ? leaveJson : close}
        end={(
          <>
            <RestoreRecipe
              setRecipe={editor.setRecipe}
              recipe={recipe}
              recipeId={recipeId}
              hasUnsavedChanges={editor.hasUnsavedChanges}
              isDisabled={isJsonView}
            />
            {!isJsonView && (
              <Button isIconOnly variant="ghost" aria-label={t("page.import")} onPress={editor.showJson}>
                <Import />
              </Button>
            )}
          </>
        )}
      />
      <ConflictDialog
        isOpen={editor.conflict.isOpen}
        isSaving={editor.isSaving}
        onKeepEditing={editor.conflict.keepEditing}
        onOverwrite={() => void editor.conflict.overwrite()}
        onDiscard={editor.conflict.discard}
      />
      <DiscardDialog
        isOpen={editor.leaveGuard.isAsking}
        onOpenChange={(isOpen) => !isOpen && editor.leaveGuard.stay()}
        onDiscard={editor.leaveGuard.leave}
      />
      {isJsonView && (
        <Content narrow>
          <JsonView value={json} onChange={editor.changeJson} error={editor.jsonError} onImportUrl={editor.importFromUrl} />
        </Content>
      )}
      <Form id={FORM_ID} validationBehavior="aria" onSubmit={editor.save} className={isJsonView ? "hidden" : "contents"}>
        <Content narrow>
          {problems.length > 0 && <ProblemsAlert problems={problems} />}
          {editor.imported && (
            <ImportAlerts imported={editor.imported} recipe={recipe} allCategories={allCategories} />
          )}
          <PhotoSection
            cover={saved}
            title={recipe.title}
            categories={coverCategories}
            photoChange={photo.photoChange}
            isCompressing={photo.isCompressing}
            onPick={photo.pick}
            onRemove={photo.remove}
          />
          <BasicsSection
            title={recipe.title}
            description={recipe.description}
            language={recipe.language}
            categoryIds={recipe.categoryIds}
            visibility={recipe.visibility}
            allCategories={allCategories}
            titleError={titleError}
            onChange={update}
          />
          <SourcesSection sources={recipe.sources} onChange={update} />
          <TimesSection
            prepTime={recipe.prepTime}
            cookingTime={recipe.cookingTime}
            difficulty={recipe.difficulty}
            rating={recipe.rating}
            onChange={update}
          />
          <IngredientsSection
            ingredientCategories={recipe.ingredientCategories}
            amountsTo={recipe.amountsTo}
            language={recipe.language}
            onChange={update}
          />
          <StepsSection
            stepCategories={recipe.stepCategories}
            language={recipe.language}
            ingredients={ingredientNames}
            pictures={editor.pictures}
            onChange={update}
          />
          <Card>
            <Card.Content>
              <TextField value={recipe.note} onChange={(note) => update({ note })}>
                <Label>{t("notes.label")}</Label>
                <TextArea rows={3} placeholder={t("notes.placeholder")} />
              </TextField>
            </Card.Content>
          </Card>
        </Content>
      </Form>
      <ActionFooter>
        {isJsonView
          ? (
              // Another key from the save button: the click that applies the JSON must not land on a submit button
              <>
                <Button key="cancel" variant="tertiary" onPress={leaveJson}>
                  {t("page.cancelImport")}
                </Button>
                <Button key="preview" variant="primary" fullWidth onPress={editor.previewJson}>
                  <Eye />
                  {t("page.previewRecipe")}
                </Button>
              </>
            )
          : (
              <Button key="save" type="submit" form={FORM_ID} variant="primary" fullWidth isPending={editor.isSaving} isDisabled={editor.isCompressing}>
                {t("page.saveRecipe")}
              </Button>
            )}
      </ActionFooter>
    </>
  );
};
