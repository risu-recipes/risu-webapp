import type { FC } from "react";
import { Button } from "@heroui/react";
import { useTranslation } from "react-i18next";
import { SectionLoading } from "../../../components/loading/sectionLoading";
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
        {isLoading && <SectionLoading />}
        {isError && <Button variant="secondary" onPress={retry}>{t("addToCollection.failed")}</Button>}
        {!isLoading && !isError && (
          <div className="border-border bg-surface rounded-card divide-border divide-y border">
            {collections.length === 0 && <p className="hint p-3">{t("addToCollection.empty")}</p>}
            {collections.map((collection) => (
              <CollectionChoice key={collection.id} collection={collection} isDisabled={isPending} onToggle={() => void toggle(collection)} />
            ))}
            <NewCollectionRow isPending={isPending} onCreate={createAndAdd} />
          </div>
        )}
      </ResponsiveDialog.Body>
      <ResponsiveDialog.Footer>
        <Button fullWidth variant="primary" size="lg" onPress={onDone}>{t("addToCollection.done")}</Button>
      </ResponsiveDialog.Footer>
    </>
  );
};
