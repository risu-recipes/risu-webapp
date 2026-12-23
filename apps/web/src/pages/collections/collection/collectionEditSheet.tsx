import type { Collection } from "@risu/shared/collection";
import type { FC } from "react";
import type { PhotoChange } from "../../addRecipe/utils/photoEditor";
import { useTranslation } from "react-i18next";
import { usePhotoEditor } from "../../addRecipe/photoSection/usePhotoEditor";
import { CollectionFormSheet } from "../collectionForm/collectionFormSheet";
import { CollectionPictureField } from "./collectionPictureField";

interface CollectionEditSheetProps {
  collection: Pick<Collection, "id" | "name" | "description" | "hasCover" | "imageVersion" | "coverRecipe">;
  isPending: boolean;
  /** `picture` is the change of the collection's own picture, if any */
  onSubmit: (name: string, description: string, picture?: PhotoChange) => Promise<boolean>;
  onClose: () => void;
}

/** Name, description and picture of a collection; the picture is saved with the rest. */
export const CollectionEditSheet: FC<CollectionEditSheetProps> = ({ collection, isPending, onSubmit, onClose }) => {
  const { t } = useTranslation("community");
  const picture = usePhotoEditor(collection.hasCover);
  return (
    <CollectionFormSheet
      title={t("collection.editSheet.title")}
      submitLabel={t("collection.editSheet.save")}
      initial={collection}
      isPending={isPending || picture.isCompressing}
      onSubmit={({ name, description }) => onSubmit(name, description, picture.photoChange)}
      onClose={onClose}
    >
      <CollectionPictureField collection={collection} photoChange={picture.photoChange} isCompressing={picture.isCompressing} onPick={(file) => void picture.pick(file)} onRemove={picture.remove} />
    </CollectionFormSheet>
  );
};
