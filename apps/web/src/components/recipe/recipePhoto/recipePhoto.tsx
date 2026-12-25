import type { Category } from "@risu/shared/category";
import type { RecipeMeta } from "@risu/shared/recipe";
import type { FC } from "react";
import { recipeCoverUrl } from "@risu/shared/image";
import { useState } from "react";
import { objectPosition } from "@/utils/photos/picturePosition";
import { getCategoryVisual } from "@/utils/recipeUtils/categoryVisual";

export type PhotoSize = "thumb" | "full";

interface RecipePhotoProps {
  recipe: Pick<RecipeMeta, "id" | "hasCover" | "coverPosition" | "imageVersion"> & { title: string };
  categories?: Category[];
  /** Which stored size of the cover to show; "thumb" suits cards and lists. */
  size?: PhotoSize;
  /** Shown instead of the stored cover: a photo picked but not saved yet; null for none. */
  src?: string | null;
  /** Size and shape, e.g. "aspect-4/3 w-full rounded-card". */
  className?: string;
  iconClassName?: string;
  /** Lazy by default; use "eager" for images in view on load. */
  loading?: "lazy" | "eager";
}

/** Recipe cover, or a placeholder tinted and iconed by the recipe's category; also when the picture cannot be loaded. */
export const RecipePhoto: FC<RecipePhotoProps> = ({
  recipe,
  categories,
  size = "thumb",
  src,
  className = "",
  iconClassName = "size-8",
  loading = "lazy",
}) => {
  const url = src === undefined ? recipeCoverUrl(recipe, size === "full" ? "cover" : "thumb") : src;
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  if (url && url !== failedUrl) {
    return (
      <img
        src={url}
        alt={recipe.title}
        loading={loading}
        decoding="async"
        onError={() => setFailedUrl(url)}
        className={`photo ${className}`}
        style={objectPosition(recipe.coverPosition)}
      />
    );
  }
  const visual = getCategoryVisual(categories);
  return (
    <div className={`photo ${className}`} data-tint={visual.tint} aria-hidden>
      <visual.icon className={iconClassName} strokeWidth={1.5} />
    </div>
  );
};
