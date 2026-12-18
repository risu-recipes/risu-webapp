import type { CollectionSummary } from "@risu/shared/collection";
import type { FC } from "react";
import { Library } from "lucide-react";
import { useTranslation } from "react-i18next";
import { RecipePhoto } from "../recipePhoto/recipePhoto";

interface CollectionCoverProps {
  collection: Pick<CollectionSummary, "name" | "coverRecipe">;
  className?: string;
}

/** The first picture of a collection, or a neutral tile when none of its recipes has one. */
export const CollectionCover: FC<CollectionCoverProps> = ({ collection, className = "" }) => {
  const { t } = useTranslation("community");
  const { coverRecipe } = collection;
  if (coverRecipe?.hasCover) {
    return <RecipePhoto recipe={{ ...coverRecipe, title: collection.name }} className={className} />;
  }
  return (
    <div role="img" aria-label={t("card.noCover")} className={`photo ${className}`}>
      <Library className="size-8" strokeWidth={1.5} />
    </div>
  );
};
