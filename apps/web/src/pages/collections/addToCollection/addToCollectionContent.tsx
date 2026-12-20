import type { FC } from "react";
import type { SaveState } from "./saveRow";
import { Button, Card } from "@heroui/react";
import { useTranslation } from "react-i18next";
import { PhotoRowsLoading } from "../../../components/loading/photoRowsLoading";
import { ResponsiveDialog } from "../../../components/responsiveDialog/responsiveDialog";
import { useRecipeCollections } from "../../../hooks/useRecipeCollections";
import { CollectionChoice } from "./collectionChoice";
import { NewCollectionRow } from "./newCollectionRow";
import { SaveRow } from "./saveRow";

/** The sheet's body and footer; it loads the collections only while the sheet is open. */
export const AddToCollectionContent: FC<{ recipeId: string; save?: SaveState; onDone: () => void }> = ({ recipeId, save, onDone }) => {
  const { t } = useTranslation("community");
  const { collections, isLoading, isError, isPending, retry, toggle, createAndAdd } = useRecipeCollections(recipeId);
  return (
    <>
      <ResponsiveDialog.Body className="flex flex-col gap-3">
        <Card className="list-card">
          <div className="divide-border divide-y">
            {save && <SaveRow recipeId={recipeId} {...save} />}
            {isLoading && <PhotoRowsLoading count={3} lead="checkbox" hasNewButton />}
            {isError && (
              <Button variant="secondary" className="m-3" onPress={retry}>
                {t("addToCollection.failed")}
              </Button>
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
