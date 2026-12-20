import type { FC } from "react";
import { Button, Card } from "@heroui/react";
import { useTranslation } from "react-i18next";
import { PhotoRowsLoading } from "../../../components/loading/photoRowsLoading";
import { ResponsiveDialog } from "../../../components/responsiveDialog/responsiveDialog";
import { useRecipeCollections } from "../../../hooks/useRecipeCollections";
import { CollectionChoice } from "./collectionChoice";
import { NewCollectionRow } from "./newCollectionRow";

/** The sheet's body and footer; it loads the collections only while the sheet is open. */
export const AddToCollectionContent: FC<{ recipeId: string; onDone: () => void }> = ({ recipeId, onDone }) => {
  const { t } = useTranslation("community");
  const { collections, isLoading, isError, isPending, retry, toggle, createAndAdd } = useRecipeCollections(recipeId);
  return (
    <>
      <ResponsiveDialog.Body className="flex flex-col gap-3">
        {isLoading && <PhotoRowsLoading count={3} bordered lead="checkbox" hasNewButton />}
        {isError && <Button variant="secondary" onPress={retry}>{t("addToCollection.failed")}</Button>}
        {!isLoading && !isError && (
          <Card className="list-card">
            <div className="divide-border divide-y">
              {collections.length === 0 && <p className="hint p-3">{t("addToCollection.empty")}</p>}
              {collections.map((collection) => (
                <CollectionChoice key={collection.id} collection={collection} onToggle={() => void toggle(collection)} />
              ))}
              <NewCollectionRow isPending={isPending} onCreate={createAndAdd} />
            </div>
          </Card>
        )}
      </ResponsiveDialog.Body>
      <ResponsiveDialog.Footer>
        <Button fullWidth variant="primary" onPress={onDone}>{t("addToCollection.done")}</Button>
      </ResponsiveDialog.Footer>
    </>
  );
};
