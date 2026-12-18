import type { FC } from "react";
import type { RecipeCategory } from "../../../models/recipe";
import type { PhotoChange } from "../utils/photoEditor";
import { Button, Card } from "@heroui/react";
import { ImagePlus, Trash2 } from "lucide-react";
import { FileTrigger } from "react-aria-components";
import { useTranslation } from "react-i18next";
import { RecipePhoto } from "../../../components/recipePhoto/recipePhoto";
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

export const PhotoSection: FC<PhotoSectionProps> = ({
  cover,
  title,
  categories,
  photoChange,
  isCompressing,
  onPick,
  onRemove,
}) => {
  const { t } = useTranslation("editor");

  return (
    <Card>
      <Card.Content className="flex flex-col gap-3">
        <RecipePhoto
          recipe={{ ...cover, title }}
          src={previewSrc(photoChange)}
          size="full"
          categories={categories}
          className="h-44 w-full"
          iconClassName="size-10"
        />
        <div className="flex gap-2">
          <FileTrigger
            acceptedFileTypes={["image/*"]}
            onSelect={(files) => {
              const file = files?.[0];
              if (file) onPick(file);
            }}
          >
            <Button variant="secondary" isPending={isCompressing}>
              <ImagePlus />
              {t("photo.choose")}
            </Button>
          </FileTrigger>
          {hasUpload(cover.hasCover, photoChange) && (
            <Button variant="ghost" onPress={onRemove}>
              <Trash2 />
              {t("photo.remove")}
            </Button>
          )}
        </div>
      </Card.Content>
    </Card>
  );
};
