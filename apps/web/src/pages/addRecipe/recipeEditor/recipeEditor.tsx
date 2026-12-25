import type { FC } from "react";
import type { SavedPictures } from "./useRecipeEditor";
import type { RecipeDraft } from "@/models/recipe";
import { Button, Form, TextArea, TextField } from "@heroui/react";
import { ArrowLeft, Eye, X } from "lucide-react";
import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { DiscardDialog } from "@/components/dialogs/discardDialog/discardDialog";
import { ActionFooter } from "@/components/layouts/actionFooter/actionFooter";
import { Content } from "@/components/layouts/content";
import { PageHeader } from "@/components/navigation/pageHeader/pageHeader";
import { useBack } from "@/hooks/useBack";
import { useViewArrival } from "@/hooks/useViewArrival";
import { BasicsSection } from "../basicsSection/basicsSection";
import { ConflictDialog } from "../conflictDialog/conflictDialog";
import { DetailsSection } from "../detailsSection/detailsSection";
import { EditorActions } from "../editorActions/editorActions";
import { EditorSection } from "../editorSection/editorSection";
import { ImportAlerts } from "../importAlerts/importAlerts";
import { IngredientsSection } from "../ingredientsSection/ingredientsSection";
import { ImportView } from "../jsonView/importView";
import { JsonText } from "../jsonView/jsonText";
import { PhotoSection } from "../photoSection/photoSection";
import { ProblemsAlert } from "../problemsAlert/problemsAlert";
import { useIngredientNames } from "../stepsSection/stepIngredientLinks";
import { StepsSection } from "../stepsSection/stepsSection";
import { ingredientProblems, titleProblem } from "../utils/validateRecipe";
import { useFocusAfterSaving } from "./useFocusAfterSaving";
import { noPictures, useRecipeEditor } from "./useRecipeEditor";

const FORM_ID = "recipe-form";

interface RecipeEditorProps {
  /** Set when editing an existing recipe. */
  recipeId?: string;
  /** Read once; the editor owns the state from then on. */
  initialRecipe: RecipeDraft;
  /** A draft that was not saved, to go on with instead of `initialRecipe`. Read once. */
  draft?: RecipeDraft;
  /** The backup `draft` was taken from, which goes once the recipe is saved. */
  draftId?: string;
  /** The saved recipe's cover and step pictures; a new recipe has none. */
  savedPictures?: SavedPictures;
  /** The `updatedAt` of the recipe being edited, so saving cannot overwrite a newer version. */
  baseUpdatedAt?: string;
  /** Opens in the JSON view, to import a recipe. */
  startInJson?: boolean;
}

export const RecipeEditor: FC<RecipeEditorProps> = ({ recipeId, initialRecipe, draft, draftId, savedPictures = noPictures, baseUpdatedAt, startInJson }) => {
  const { t } = useTranslation("editor");
  const editor = useRecipeEditor({ recipeId, initialRecipe, draft, draftId, savedPictures, baseUpdatedAt, startInJson });
  const { recipe, update, photo, json, problems } = editor;
  const saveButtonRef = useFocusAfterSaving(editor.isSaving);
  const isJsonView = json !== null;
  const pageTitle = editor.isText ? t("page.jsonTitle") : isJsonView ? t("page.importTitle") : recipeId ? t("page.editTitle") : t("page.newTitle");
  useViewArrival(pageTitle);
  const titleError = titleProblem(problems) ? t("problems.titleRequired") : undefined;
  // Each section gets only its fields and stable values, so a key press renders just the part that changed
  const { allCategories } = editor;
  const coverCategories = useMemo(() => allCategories.filter((c) => recipe.categoryIds.includes(c.id)), [allCategories, recipe.categoryIds]);
  const rowProblems = useMemo(() => ingredientProblems(problems), [problems]);
  const ingredientNames = useIngredientNames(recipe.ingredientCategories);

  // With unsaved changes the leave guard holds this and asks first, as for any other way out
  const close = useBack(recipeId ? `/recipe/${recipeId}` : "/");
  // Opened from the form, the JSON view goes back to it; opened as the import page, it leaves like the close button
  const leaveJson = editor.isJsonEntry || !startInJson ? editor.hideJson : close;

  return (
    <>
      <PageHeader
        title={pageTitle}
        backIcon={isJsonView ? <ArrowLeft /> : <X />}
        backLabel={editor.isText ? t("page.backToImport") : isJsonView ? t("page.backToForm") : t("page.close")}
        onBack={editor.isText ? editor.hideText : isJsonView ? leaveJson : close}
        end={(
          <EditorActions
            onRestore={editor.restoreDraft}
            recipe={editor.draft}
            recipeId={recipeId}
            createId={editor.createId}
            baseUpdatedAt={editor.baseUpdatedAt}
            hasUnsavedChanges={editor.hasUnsavedChanges}
            onImport={editor.showJson}
            isHidden={isJsonView}
            isDisabled={editor.isSaving}
          />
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
          {editor.isText
            ? <JsonText value={json} onChange={editor.changeJson} error={editor.jsonError} />
            : <ImportView onImportUrl={editor.importFromUrl} onImportText={editor.importText} onEditJson={editor.editJson} />}
        </Content>
      )}
      <Form id={FORM_ID} validationBehavior="aria" onSubmit={editor.save} inert={editor.isSaving} className={isJsonView ? "hidden" : "contents"}>
        <Content narrow>
          {problems.length > 0 && <ProblemsAlert problems={problems} />}
          {editor.imported && (
            <ImportAlerts imported={editor.imported} recipe={recipe} allCategories={allCategories} />
          )}
          <PhotoSection
            cover={savedPictures}
            title={recipe.title}
            categories={coverCategories}
            photoChange={photo.photoChange}
            position={photo.position}
            isCompressing={photo.isCompressing}
            onPick={photo.pick}
            onRemove={photo.remove}
            onAdjust={photo.adjust}
          />
          <BasicsSection
            title={recipe.title}
            description={recipe.description}
            categoryIds={recipe.categoryIds}
            prepTime={recipe.prepTime}
            cookingTime={recipe.cookingTime}
            difficulty={recipe.difficulty}
            visibility={recipe.visibility}
            allCategories={allCategories}
            titleError={titleError}
            onChange={update}
          />
          <DetailsSection
            language={recipe.language}
            rating={recipe.rating}
            sources={recipe.sources}
            hasProblem={problems.some(({ field }) => field === "language" || field === "sources")}
            onChange={update}
          />
          <IngredientsSection
            ingredientCategories={recipe.ingredientCategories}
            amountsTo={recipe.amountsTo}
            language={recipe.language}
            problems={rowProblems}
            onChange={update}
            onDropBlank={editor.dropBlankIngredients}
            onPending={editor.setPendingPatch}
          />
          <StepsSection
            stepCategories={recipe.stepCategories}
            language={recipe.language}
            ingredients={ingredientNames}
            pictures={editor.pictures}
            onChange={update}
          />
          <EditorSection title={t("notes.label")}>
            <TextField aria-label={t("notes.label")} value={recipe.note} onChange={(note) => update({ note })}>
              <TextArea rows={3} className="text-area--grow" placeholder={t("notes.placeholder")} />
            </TextField>
          </EditorSection>
        </Content>
      </Form>
      {(editor.isText || !isJsonView) && (
        <ActionFooter>
          {editor.isText
            ? (
                // Another key from the save button: the click that applies the JSON must not land on a submit button
                <>
                  <Button key="cancel" variant="tertiary" onPress={editor.hideText}>
                    {t("page.cancelImport")}
                  </Button>
                  <Button key="preview" variant="primary" fullWidth onPress={editor.previewJson}>
                    <Eye />
                    {t("page.previewRecipe")}
                  </Button>
                </>
              )
            : (
                <Button key="save" ref={saveButtonRef} type="submit" form={FORM_ID} variant="primary" fullWidth isPending={editor.isSaving} isDisabled={editor.isCompressing}>
                  {t("page.saveRecipe")}
                </Button>
              )}
        </ActionFooter>
      )}
    </>
  );
};
