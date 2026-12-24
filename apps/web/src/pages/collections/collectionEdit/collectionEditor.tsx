import type { Collection } from "@risu/shared/collection";
import type { FC, FormEvent } from "react";
import { Button, Form, useOverlayState } from "@heroui/react";
import { X } from "lucide-react";
import { useTranslation } from "react-i18next";
import { DiscardDialog } from "@/components/dialogs/discardDialog/discardDialog";
import { Content } from "@/components/layouts/content";
import { PageHeader } from "@/components/navigation/pageHeader/pageHeader";
import { useCategories } from "@/hooks/useCategories";
import { AddRecipesSheet } from "../collection/addRecipesSheet";
import { CollectionFields } from "../collectionForm/collectionFields";
import { entryIdsOf } from "./collectionDraft";
import { CollectionPicture } from "./collectionPicture";
import { CollectionVisibility } from "./collectionVisibility";
import { EditableRecipes } from "./editableRecipes";
import { useCollectionEditor } from "./useCollectionEditor";

const FORM_ID = "collection-edit-form";

/** Edit mode of a collection: picture, name, description, who can see it and its recipes. Leaving with changes asks first. */
export const CollectionEditor: FC<{ collection: Collection }> = ({ collection }) => {
  const { t } = useTranslation(["community", "common"]);
  const categories = useCategories();
  const editor = useCollectionEditor(collection);
  const { draft, update, picture, isSaving, leaveGuard } = editor;
  const addSheet = useOverlayState();

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    void editor.save();
  };

  return (
    <div className="flex flex-1 flex-col">
      <PageHeader
        title={t("community:collection.edit")}
        backIcon={<X />}
        backLabel={t("common:actions.cancel")}
        onBack={editor.leave}
        end={(
          <Button type="submit" form={FORM_ID} size="sm" variant="primary" isPending={isSaving} isDisabled={picture.isCompressing}>
            {t("community:collection.saveChanges")}
          </Button>
        )}
      />
      <Content narrow pageFooter className="gap-5">
        <Form id={FORM_ID} className="flex flex-col gap-5" inert={isSaving} onSubmit={handleSubmit}>
          <CollectionPicture collection={editor.saved} recipes={draft.recipes} categories={categories} picture={picture} />
          <CollectionFields name={draft.name} description={draft.description} onChange={update} />
          <CollectionVisibility value={draft.visibility} isDisabled={isSaving} onChange={(visibility) => update({ visibility })} />
          <EditableRecipes
            recipes={draft.recipes}
            unavailableRecipeIds={draft.unavailableRecipeIds}
            categories={categories}
            viewerId={collection.owner.id}
            isShared={draft.visibility !== "private"}
            onChange={update}
            onAdd={addSheet.open}
          />
        </Form>
      </Content>
      {addSheet.isOpen && (
        <AddRecipesSheet
          presentIds={entryIdsOf(draft)}
          isPending={false}
          onAdd={async (recipes) => {
            update({ recipes: [...draft.recipes, ...recipes] });
            return true;
          }}
          onClose={addSheet.close}
        />
      )}
      <DiscardDialog what="collection" isOpen={leaveGuard.isAsking} onOpenChange={(isOpen) => !isOpen && leaveGuard.stay()} onDiscard={leaveGuard.leave} />
    </div>
  );
};
