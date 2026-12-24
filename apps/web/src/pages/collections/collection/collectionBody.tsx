import type { Collection } from "@risu/shared/collection";
import type { FC } from "react";
import { Button, useOverlayState } from "@heroui/react";
import { Flag } from "lucide-react";
import { useTranslation } from "react-i18next";
import { UserAvatar } from "@/components/badges/userAvatar/userAvatar";
import { CollectionCover } from "@/components/collection/collectionCover/collectionCover";
import { DeleteDialog } from "@/components/dialogs/deleteDialog/deleteDialog";
import { ReportSheet } from "@/components/dialogs/reportSheet/reportSheet";
import { useCategories } from "@/hooks/useCategories";
import { ownerName } from "@/utils/ownerName";
import { AddRecipesSheet } from "./addRecipesSheet";
import { CollectionEditSheet } from "./collectionEditSheet";
import { CollectionMenu } from "./collectionMenu";
import { CollectionMosaic } from "./collectionMosaic";
import { CollectionRecipes } from "./collectionRecipes";
import { CollectionSaveButton } from "./collectionSaveButton";
import { CollectionVisibility } from "./collectionVisibility";
import { useCollectionActions } from "./useCollectionActions";

interface CollectionBodyProps {
  collection: Collection;
  /** The signed-in viewer, if any */
  viewerId?: string;
  onChanged: () => void;
}

/** An open collection: the owner edits it, everyone else reads it and can save it. */
export const CollectionBody: FC<CollectionBodyProps> = ({ collection, viewerId, onChanged }) => {
  const { t } = useTranslation("community");
  const categories = useCategories();
  const actions = useCollectionActions(collection, onChanged);
  const editSheet = useOverlayState();
  const deleteDialog = useOverlayState();
  const reportSheet = useOverlayState();
  const addSheet = useOverlayState();
  const isOwner = collection.owner.id === viewerId;
  const owner = ownerName(collection.owner.id, collection.owner.displayName);

  return (
    <>
      {collection.hasCover
        ? <CollectionCover collection={collection} size="cover" className="aspect-5/2 w-full rounded-card" />
        : <CollectionMosaic recipes={collection.recipes} categories={categories} />}
      <div className="flex items-start justify-between gap-3">
        <h2 className="font-display text-2xl leading-tight font-bold tracking-tight">{collection.name}</h2>
        {isOwner && <CollectionMenu name={collection.name} onEdit={editSheet.open} onDelete={deleteDialog.open} />}
        {!isOwner && viewerId && (collection.visibility === "public" || collection.saved) && (
          <CollectionSaveButton isSaved={collection.saved} isPending={actions.isPending} onSave={() => void actions.save()} onUnsave={() => void actions.unsave()} />
        )}
      </div>
      {collection.description && <p className="whitespace-pre-line">{collection.description}</p>}
      <div className="text-muted flex items-center gap-2 text-sm">
        <UserAvatar name={owner} size="sm" />
        {isOwner ? t("collection.byYou") : t("collection.byOwner", { name: owner })}
        {!isOwner && viewerId && collection.visibility === "public" && (
          <Button size="sm" variant="ghost" className="ml-auto" onPress={reportSheet.open}>
            <Flag />
            {t("collection.report")}
          </Button>
        )}
      </div>
      {isOwner && (
        <CollectionVisibility value={collection.visibility} isDisabled={actions.isPending} onChange={(visibility) => void actions.setVisibility(visibility)} />
      )}
      <CollectionRecipes collection={collection} categories={categories} viewerId={viewerId} actions={isOwner ? actions : undefined} onAddRecipes={isOwner ? addSheet.open : undefined} onChanged={onChanged} />
      {isOwner && addSheet.isOpen && (
        <AddRecipesSheet presentIds={[...collection.recipes.map((recipe) => recipe.id), ...collection.unavailableRecipeIds]} isPending={actions.isPending} onAdd={actions.addRecipes} onClose={addSheet.close} />
      )}
      {isOwner && editSheet.isOpen && (
        <CollectionEditSheet collection={collection} isPending={actions.isPending} onSubmit={actions.edit} onClose={editSheet.close} />
      )}
      {!isOwner && viewerId && (
        <ReportSheet
          targetId={collection.id}
          targetType="collection"
          title={collection.name}
          ownerName={owner}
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
