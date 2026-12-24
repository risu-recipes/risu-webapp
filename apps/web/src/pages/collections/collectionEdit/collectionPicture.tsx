import type { Collection } from "@risu/shared/collection";
import type { RecipeSummary } from "@risu/shared/recipe";
import type { FC } from "react";
import type { usePhotoEditor } from "@/hooks/usePhotoEditor";
import type { RecipeCategory } from "@/models/recipe";
import { useTranslation } from "react-i18next";
import { CollectionCover } from "@/components/collection/collectionCover/collectionCover";
import { PictureButton } from "@/components/fields/pictureButton/pictureButton";
import { hasUpload, previewSrc } from "@/utils/photos/photoEditor";
import { CollectionMosaic } from "../collection/collectionMosaic";

interface CollectionPictureProps {
  collection: Collection;
  /** The recipes as they are in the draft, whose pictures show without an own one */
  recipes: RecipeSummary[];
  categories: RecipeCategory[];
  /** The pending change, applied on save */
  picture: ReturnType<typeof usePhotoEditor>;
}

/** The collection's picture in edit mode, its own one or those of its recipes, with the button to change it. */
export const CollectionPicture: FC<CollectionPictureProps> = ({ collection, recipes, categories, picture }) => {
  const { t } = useTranslation("community");
  const hasPicture = hasUpload(collection.hasCover, picture.photoChange);
  return (
    <section className="relative" aria-label={t("collection.picture.label")}>
      {hasPicture
        ? <CollectionCover collection={collection} size="cover" src={previewSrc(picture.photoChange)} className="aspect-5/2 w-full rounded-card" />
        : <CollectionMosaic recipes={recipes} categories={categories} />}
      <PictureButton
        hasPicture={hasPicture}
        isPending={picture.isCompressing}
        texts={{
          add: t("collection.picture.change"),
          change: t("collection.picture.change"),
          changeLabel: t("collection.picture.change"),
          choose: t("collection.picture.choose"),
          remove: t("collection.picture.remove"),
        }}
        onPick={(file) => void picture.pick(file)}
        onRemove={picture.remove}
      />
    </section>
  );
};
