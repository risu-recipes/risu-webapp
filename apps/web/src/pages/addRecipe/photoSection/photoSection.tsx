import type { RecipeCategory } from "@/models/recipe";
import type { PhotoChange } from "@/utils/photos/photoEditor";
import { Button } from "@heroui/react";
import { Camera, ImageUp, Trash2 } from "lucide-react";
import { memo, useRef } from "react";
import { useTranslation } from "react-i18next";
import { MenuSheet } from "@/components/dialogs/menuSheet/menuSheet";
import { RecipePhoto } from "@/components/recipe/recipePhoto/recipePhoto";
import { hasUpload, previewSrc } from "@/utils/photos/photoEditor";
import { PictureInput } from "../pictureInput/pictureInput";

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
  const fileRef = useRef<HTMLInputElement>(null);
  const choose = () => fileRef.current?.click();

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
      <PictureInput ref={fileRef} onPick={onPick} />
      {hasUpload(cover.hasCover, photoChange)
        ? (
            <MenuSheet
              label={t("photo.changeLabel")}
              title={t("photo.changeLabel")}
              trigger={(open) => (
                <Button className="photo-change" size="sm" variant="secondary" isPending={isCompressing} aria-label={t("photo.changeLabel")} onPress={open}>
                  <Camera />
                  {t("photo.change")}
                </Button>
              )}
              items={[
                { id: "choose", title: t("photo.choose"), icon: <ImageUp />, onPress: choose },
                { id: "remove", title: t("photo.remove"), icon: <Trash2 />, isDanger: true, onPress: onRemove },
              ]}
            />
          )
        : (
            <Button className="photo-change" size="sm" variant="secondary" isPending={isCompressing} onPress={choose}>
              <Camera />
              {t("photo.add")}
            </Button>
          )}
    </div>
  );
});
