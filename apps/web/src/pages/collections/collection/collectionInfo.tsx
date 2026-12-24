import type { Collection } from "@risu/shared/collection";
import type { FC } from "react";
import type { RecipeCategory } from "@/models/recipe";
import { Bookmark } from "lucide-react";
import { useTranslation } from "react-i18next";
import { VisibilityBadge } from "@/components/badges/visibilityBadge/visibilityBadge";
import { CollectionCover } from "@/components/collection/collectionCover/collectionCover";
import { ownerName } from "@/utils/ownerName";
import { CollectionMosaic } from "./collectionMosaic";

interface CollectionInfoProps {
  collection: Collection;
  categories: RecipeCategory[];
  isOwner: boolean;
}

/** What a collection is: its picture, name and description, and a line with how many recipes, who can see it, whose it is and whether the viewer saved it. */
export const CollectionInfo: FC<CollectionInfoProps> = ({ collection, categories, isOwner }) => {
  const { t } = useTranslation("community");
  const { owner } = collection;
  return (
    <>
      {collection.hasCover
        ? <CollectionCover collection={collection} size="cover" className="aspect-5/2 w-full rounded-card" />
        : <CollectionMosaic recipes={collection.recipes} categories={categories} />}
      <div className="flex flex-col gap-1.5">
        <h1 className="hero-title">{collection.name}</h1>
        {collection.description && <p className="whitespace-pre-line">{collection.description}</p>}
        <p className="collection-facts">
          <span>{t("collection.recipes", { count: collection.recipes.length })}</span>
          <VisibilityBadge visibility={collection.visibility} />
          <span>{isOwner ? t("collection.byYouShort") : t("card.by", { name: ownerName(owner.id, owner.displayName) })}</span>
          {collection.saved && (
            <span className="collection-facts__saved">
              <Bookmark aria-hidden />
              {t("collection.saved")}
            </span>
          )}
        </p>
      </div>
    </>
  );
};
