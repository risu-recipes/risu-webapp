import type { RecipeCategory } from "../../../models/recipe";
import type { PhotoChange } from "../utils/photoEditor";
import { Button, Dropdown, Label } from "@heroui/react";
import { Camera } from "lucide-react";
import { memo, useRef } from "react";
import { useTranslation } from "react-i18next";
import { RecipePhoto } from "../../../components/recipePhoto/recipePhoto";
import { PictureInput } from "../pictureInput/pictureInput";
import { hasUpload, previewSrc } from "../utils/photoEditor";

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

/** The cover with one button on it: "Add photo", or "Change" with a menu to choose another or remove it. */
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
            <Dropdown>
              <Button className="photo-change" size="sm" variant="secondary" isPending={isCompressing} aria-label={t("photo.changeLabel")}>
                <Camera />
                {t("photo.change")}
              </Button>
              <Dropdown.Popover>
                <Dropdown.Menu aria-label={t("photo.changeLabel")}>
                  <Dropdown.Item id="choose" textValue={t("photo.choose")} onAction={choose}>
                    {t("photo.choose")}
                  </Dropdown.Item>
                  <Dropdown.Item id="remove" textValue={t("photo.remove")} variant="danger" onAction={onRemove}>
                    <Label>{t("photo.remove")}</Label>
                  </Dropdown.Item>
                </Dropdown.Menu>
              </Dropdown.Popover>
            </Dropdown>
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
