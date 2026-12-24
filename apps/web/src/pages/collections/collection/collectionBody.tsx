import type { Collection } from "@risu/shared/collection";
import type { FC } from "react";
import { Button, useOverlayState } from "@heroui/react";
import { Bookmark, Pencil, Plus } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router";
import { DeleteDialog } from "@/components/dialogs/deleteDialog/deleteDialog";
import { ReportSheet } from "@/components/dialogs/reportSheet/reportSheet";
import { Content } from "@/components/layouts/content";
import { useFocusHandover } from "@/components/lists/selection/useFocusHandover";
import { useSelection } from "@/components/lists/selection/useSelection";
import { PageHeader } from "@/components/navigation/pageHeader/pageHeader";
import { useCategories } from "@/hooks/useCategories";
import { ownerName } from "@/utils/ownerName";
import { AddRecipesSheet } from "./addRecipesSheet";
import { CollectionInfo } from "./collectionInfo";
import { CollectionMenu } from "./collectionMenu";
import { CollectionRecipes } from "./collectionRecipes";
import { useCollectionActions } from "./useCollectionActions";

interface CollectionBodyProps {
  collection: Collection;
  /** The signed-in viewer, if any */
  viewerId?: string;
  onChanged: () => void;
}

/** An open collection to read. The owner adds recipes here and changes everything else in edit mode; others can save it. */
export const CollectionBody: FC<CollectionBodyProps> = ({ collection, viewerId, onChanged }) => {
  const { t } = useTranslation("community");
  const navigate = useNavigate();
  const categories = useCategories();
  const actions = useCollectionActions(collection, onChanged);
  const deleteDialog = useOverlayState();
  const reportSheet = useOverlayState();
  const addSheet = useOverlayState();
  const { recipes, unavailableRecipeIds, owner } = collection;
  const selection = useSelection(recipes, recipes, viewerId !== undefined);
  const { startRef, stopRef } = useFocusHandover(selection.isSelecting);
  const isOwner = owner.id === viewerId;
  const isOthers = viewerId !== undefined && !isOwner;
  const isPublic = collection.visibility === "public";
  /** The button goes once it is saved, so the focus moves to where it is removed again */
  const save = async () => {
    if (await actions.save()) startRef.current?.focus({ preventScroll: true });
  };

  return (
    <>
      <PageHeader
        end={viewerId && !selection.isSelecting && (
          <>
            {isOwner && (
              <Button isIconOnly variant="ghost" aria-label={t("collection.edit")} onPress={() => navigate(`/collections/${collection.id}/edit`)}>
                <Pencil />
              </Button>
            )}
            <CollectionMenu
              name={collection.name}
              buttonRef={startRef}
              onSelect={recipes.length > 0 ? () => selection.start() : undefined}
              onUnsave={isOthers && collection.saved ? () => void actions.unsave() : undefined}
              onReport={isOthers && isPublic ? reportSheet.open : undefined}
              onDelete={isOwner ? deleteDialog.open : undefined}
            />
          </>
        )}
      />
      <Content narrow pageFooter className="gap-4">
        <CollectionInfo collection={collection} categories={categories} isOwner={isOwner} />
        {isOwner && !selection.isSelecting && (
          <Button fullWidth variant="secondary" onPress={addSheet.open}>
            <Plus />
            {t("addRecipes.button")}
          </Button>
        )}
        {isOthers && !selection.isSelecting && isPublic && !collection.saved && (
          <Button fullWidth variant="primary" isPending={actions.isPending} onPress={() => void save()}>
            <Bookmark />
            {t("collection.save")}
          </Button>
        )}
        <CollectionRecipes collection={collection} categories={categories} viewerId={viewerId} selection={selection} stopRef={stopRef} onChanged={onChanged} />
        {unavailableRecipeIds.length > 0 && !selection.isSelecting && (
          <p className="hint px-1">
            {t("collection.unavailable", { count: unavailableRecipeIds.length })}
            {" "}
            <button type="button" className="text-link" disabled={actions.isPending} onClick={() => void actions.removeUnavailable()}>
              {t("collection.unavailableRemove", { count: unavailableRecipeIds.length })}
            </button>
          </p>
        )}
      </Content>
      {addSheet.isOpen && (
        <AddRecipesSheet
          presentIds={[...recipes.map((recipe) => recipe.id), ...unavailableRecipeIds]}
          isPending={actions.isPending}
          onAdd={(added) => actions.addRecipes(added.map((recipe) => recipe.id))}
          onClose={addSheet.close}
        />
      )}
      {isOthers && (
        <ReportSheet
          targetId={collection.id}
          targetType="collection"
          title={collection.name}
          ownerName={ownerName(owner.id, owner.displayName)}
          isOpen={reportSheet.isOpen}
          onOpenChange={reportSheet.setOpen}
        />
      )}
      <DeleteDialog
        isOpen={deleteDialog.isOpen}
        onClose={deleteDialog.close}
        onDelete={async () => void (await actions.delete())}
        title={t("collection.deleteDialog.title")}
        description={t("collection.deleteDialog.description", { name: collection.name })}
      />
    </>
  );
};
