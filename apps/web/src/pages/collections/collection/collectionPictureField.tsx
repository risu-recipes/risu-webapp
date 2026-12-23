import type { CollectionSummary } from "@risu/shared/collection";
import type { FC } from "react";
import type { PhotoChange } from "../../addRecipe/utils/photoEditor";
import { Button } from "@heroui/react";
import { ImagePlus, Trash2 } from "lucide-react";
import { FileTrigger } from "react-aria-components";
import { useTranslation } from "react-i18next";
import { CollectionCover } from "../../../components/collectionCover/collectionCover";
import { hasUpload, previewSrc } from "../../addRecipe/utils/photoEditor";

interface CollectionPictureFieldProps {
  collection: Pick<CollectionSummary, "id" | "name" | "hasCover" | "imageVersion" | "coverRecipe">;
  /** Pending change of its own picture, applied on save */
  photoChange?: PhotoChange;
  isCompressing: boolean;
  onPick: (file: File) => void;
  onRemove: () => void;
}

/** The collection's picture in the edit sheet: its own one, or the automatic one (the first recipe's), to change or remove. */
export const CollectionPictureField: FC<CollectionPictureFieldProps> = ({ collection, photoChange, isCompressing, onPick, onRemove }) => {
  const { t } = useTranslation("community");
  const hasOwn = hasUpload(collection.hasCover, photoChange);
  return (
    <section className="flex flex-col gap-2" aria-label={t("collection.picture.label")}>
      <p className="field-label">{t("collection.picture.label")}</p>
      <CollectionCover collection={collection} size="cover" src={previewSrc(photoChange)} className="aspect-5/2 w-full rounded-card" />
      <div className="flex flex-wrap gap-2">
        <FileTrigger
          acceptedFileTypes={["image/*"]}
          onSelect={(files) => {
            const file = files?.[0];
            if (file) onPick(file);
          }}
        >
          <Button variant="secondary" isPending={isCompressing}>
            <ImagePlus />
            {t("collection.picture.choose")}
          </Button>
        </FileTrigger>
        {hasOwn && (
          <Button variant="ghost" onPress={onRemove}>
            <Trash2 />
            {t("collection.picture.remove")}
          </Button>
        )}
      </div>
      <p className="hint">{t(hasOwn ? "collection.picture.ownHint" : "collection.picture.automaticHint")}</p>
    </section>
  );
};
