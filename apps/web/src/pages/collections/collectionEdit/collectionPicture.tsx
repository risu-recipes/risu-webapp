import type { Collection } from "@risu/shared/collection";
import type { RecipeSummary } from "@risu/shared/recipe";
import type { FC } from "react";
import type { usePhotoEditor } from "@/hooks/usePhotoEditor";
import type { RecipeCategory } from "@/models/recipe";
import { collectionCoverUrl } from "@risu/shared/image";
import { useTranslation } from "react-i18next";
import { CollectionCover } from "@/components/collection/collectionCover/collectionCover";
import { PictureField } from "@/components/fields/pictureField/pictureField";
import { pictureSrc } from "@/utils/photos/photoEditor";
import { CollectionMosaic } from "../collection/collectionMosaic";

interface CollectionPictureProps {
  collection: Collection;
  /** The recipes as they are in the draft, whose pictures show without an own one */
  recipes: RecipeSummary[];
  categories: RecipeCategory[];
  /** The pending change, applied on save */
  picture: ReturnType<typeof usePhotoEditor>;
}

const shapes = { frame: "aspect-5/2 w-full rounded-card", preview: "aspect-4/3 h-16" };

/** The collection's picture in edit mode, its own one or those of its recipes, with the buttons to change and adjust it. */
export const CollectionPicture: FC<CollectionPictureProps> = ({ collection, recipes, categories, picture }) => {
  const { t } = useTranslation("community");
  const src = pictureSrc(collectionCoverUrl(collection, "cover"), picture.photoChange);
  return (
    <PictureField
      src={src}
      position={picture.position}
      shapes={shapes}
      isPending={picture.isCompressing}
      texts={{
        label: t("collection.picture.label"),
        add: t("collection.picture.change"),
        change: t("collection.picture.change"),
        changeLabel: t("collection.picture.change"),
        choose: t("collection.picture.choose"),
        remove: t("collection.picture.remove"),
      }}
      onPick={(file) => void picture.pick(file)}
      onRemove={picture.remove}
      onAdjust={picture.adjust}
    >
      {src
        ? <CollectionCover collection={{ ...collection, coverPosition: picture.position }} size="cover" src={src} className={shapes.frame} />
        : <CollectionMosaic recipes={recipes} categories={categories} />}
    </PictureField>
  );
};
