import type { PicturePosition } from "@risu/shared/image";
import type { RecipeCategory } from "@/models/recipe";
import type { PhotoChange } from "@/utils/photos/photoEditor";
import { recipeCoverUrl } from "@risu/shared/image";
import { memo } from "react";
import { useTranslation } from "react-i18next";
import { PictureField } from "@/components/fields/pictureField/pictureField";
import { RecipePhoto } from "@/components/recipe/recipePhoto/recipePhoto";
import { pictureSrc } from "@/utils/photos/photoEditor";

interface PhotoSectionProps {
  /** The recipe as saved (a new recipe has no cover yet), and its title as typed. */
  cover: { id: string; hasCover: boolean; imageVersion: number };
  title: string;
  categories: RecipeCategory[];
  /** Pending change of the cover, applied on save. */
  photoChange?: PhotoChange;
  /** Which part of the cover shows, with the pending change */
  position: PicturePosition;
  isCompressing: boolean;
  onPick: (file: File) => void;
  onRemove: () => void;
  onAdjust: (position: PicturePosition) => void;
}

const shapes = { frame: "rounded-card h-44 w-full", preview: "size-16" };

/** The cover with its buttons: "Add photo", or "Adjust" and "Change" with a sheet to choose another or remove it. */
export const PhotoSection = memo(({
  cover,
  title,
  categories,
  photoChange,
  position,
  isCompressing,
  onPick,
  onRemove,
  onAdjust,
}: PhotoSectionProps) => {
  const { t } = useTranslation("editor");
  const src = pictureSrc(recipeCoverUrl(cover, "cover"), photoChange);
  return (
    <PictureField
      src={src}
      position={position}
      shapes={shapes}
      isPending={isCompressing}
      texts={{ label: t("photo.label"), add: t("photo.add"), change: t("photo.change"), changeLabel: t("photo.changeLabel"), choose: t("photo.choose"), remove: t("photo.remove") }}
      onPick={onPick}
      onRemove={onRemove}
      onAdjust={onAdjust}
    >
      <RecipePhoto
        recipe={{ ...cover, title, coverPosition: position }}
        src={src}
        size="full"
        categories={categories}
        className={shapes.frame}
        iconClassName="size-10"
      />
    </PictureField>
  );
});
