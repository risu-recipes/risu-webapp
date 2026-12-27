import type { CollectionSummary } from "@risu/shared/collection";
import type { FC } from "react";
import { collectionCoverUrl } from "@risu/shared/image";
import { Library } from "lucide-react";
import { useTranslation } from "react-i18next";
import { RecipePhoto } from "@/components/recipe/recipePhoto/recipePhoto";
import { objectPosition } from "@/utils/photos/picturePosition";

interface CollectionCoverProps {
  collection: Pick<CollectionSummary, "id" | "name" | "hasCover" | "coverPosition" | "imageVersion" | "coverRecipe">;
  size?: "thumb" | "cover";
  /** null means no own picture (automatic cover); a string is one not saved yet */
  src?: string | null;
  className?: string;
}

export const CollectionCover: FC<CollectionCoverProps> = ({ collection, size = "thumb", src, className = "" }) => {
  const { t } = useTranslation("community");
  const own = src === undefined ? collectionCoverUrl(collection, size) : src;
  if (own) {
    return <img src={own} alt={collection.name} loading="lazy" decoding="async" className={`photo ${className}`} style={objectPosition(collection.coverPosition)} />;
  }
  const { coverRecipe } = collection;
  if (coverRecipe?.hasCover) {
    return <RecipePhoto recipe={{ ...coverRecipe, title: collection.name }} size={size === "cover" ? "full" : "thumb"} className={className} />;
  }
  return (
    <div role="img" aria-label={t("card.noCover")} className={`photo ${className}`}>
      <Library className="size-8" strokeWidth={1.5} />
    </div>
  );
};
