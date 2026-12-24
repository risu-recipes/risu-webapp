import type { RecipeCategory } from "@/models/recipe";
import type { PhotoChange } from "@/utils/photos/photoEditor";
import { memo } from "react";
import { useTranslation } from "react-i18next";
import { PictureButton } from "@/components/fields/pictureButton/pictureButton";
import { RecipePhoto } from "@/components/recipe/recipePhoto/recipePhoto";
import { hasUpload, previewSrc } from "@/utils/photos/photoEditor";

interface PhotoSectionProps {
  /** The recipe as saved (a new recipe has no cover yet), and its title as typed. */
  cover: { id: string; hasCover: boolean; imageVersion: number };
  title: string;
  categories: RecipeCategory[];
  /** Pending change of the cover, applied on save. */
  photoChange?: PhotoChange;
  isCompressing: boolean;
  onPick: (file: File) => void;
  onRemove: () => void;
}

/** The cover with one button on it: "Add photo", or "Change" with a sheet to choose another or remove it. */
export const PhotoSection = memo(({
  cover,
  title,
  categories,
  photoChange,
  isCompressing,
  onPick,
  onRemove,
}: PhotoSectionProps) => {
  const { t } = useTranslation("editor");
  return (
    <div className="relative">
      <RecipePhoto
        recipe={{ ...cover, title }}
        src={previewSrc(photoChange)}
        size="full"
        categories={categories}
        className="rounded-card h-44 w-full"
        iconClassName="size-10"
      />
      <PictureButton
        hasPicture={hasUpload(cover.hasCover, photoChange)}
        isPending={isCompressing}
        texts={{ add: t("photo.add"), change: t("photo.change"), changeLabel: t("photo.changeLabel"), choose: t("photo.choose"), remove: t("photo.remove") }}
        onPick={onPick}
        onRemove={onRemove}
      />
    </div>
  );
});
