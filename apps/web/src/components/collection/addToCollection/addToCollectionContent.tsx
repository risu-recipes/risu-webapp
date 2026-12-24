import type { FC } from "react";
import type { SaveState } from "./saveRow";
import { Button, Card } from "@heroui/react";
import { useTranslation } from "react-i18next";
import { ResponsiveDialog } from "@/components/dialogs/responsiveDialog/responsiveDialog";
import { PhotoRowsLoading } from "@/components/loading/photoRowsLoading";
import { SectionError } from "@/components/states/sectionError/sectionError";
import { CollectionChoice } from "./collectionChoice";
import { NewCollectionRow } from "./newCollectionRow";
import { SaveRow } from "./saveRow";
import { useRecipeCollections } from "./useRecipeCollections";

/** The sheet's body and footer; it loads the collections only while the sheet is open. */
export const AddToCollectionContent: FC<{ recipeId: string; save?: SaveState; onDone: () => void }> = ({ recipeId, save, onDone }) => {
  const { t } = useTranslation("community");
  const { collections, isLoading, isError, isPending, retry, toggle, createAndAdd } = useRecipeCollections(recipeId);
  return (
    <>
      <ResponsiveDialog.Body className="flex flex-col gap-3">
        {save && <SaveRow recipeId={recipeId} {...save} />}
        <Card className="list-card">
          <div className="divide-border divide-y">
            {isLoading && <PhotoRowsLoading count={3} lead="checkbox" hasNewButton />}
            {isError && (
              <div className="p-3">
                <SectionError variant="plain" onRetry={retry} />
              </div>
            )}
            {!isLoading && !isError && (
              <>
                {collections.length === 0 && <p className="hint p-3">{t("addToCollection.empty")}</p>}
                {collections.map((collection) => (
                  <CollectionChoice key={collection.id} collection={collection} onToggle={() => void toggle(collection)} />
                ))}
                <NewCollectionRow isPending={isPending} onCreate={createAndAdd} />
              </>
            )}
          </div>
        </Card>
      </ResponsiveDialog.Body>
      <ResponsiveDialog.Footer>
        <Button fullWidth variant="primary" onPress={onDone}>{t("addToCollection.done")}</Button>
      </ResponsiveDialog.Footer>
    </>
  );
};
