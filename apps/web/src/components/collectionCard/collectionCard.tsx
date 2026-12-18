import type { CollectionListItem } from "@risu/shared/collection";
import type { FC } from "react";
import { Globe, Lock } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { isStub } from "../../utils/collections/collectionList";
import { ownerName } from "../../utils/ownerName";
import { CollectionCover } from "../collectionCover/collectionCover";
import { SaveToggle } from "../saveToggle/saveToggle";

interface CollectionCardProps {
  collection: CollectionListItem;
  /** Whose collections are not named; the card says "by <name>" for everyone else's. */
  viewerId?: string;
  /** Shown on someone else's collection; without it there is no save button (visitors cannot save). */
  onToggleSave?: (collection: CollectionListItem) => void;
}

/** Cover, name and who it is by of a collection, with a save button on other people's. */
export const CollectionCard: FC<CollectionCardProps> = ({ collection, viewerId, onToggleSave }) => {
  const { t } = useTranslation("community");
  const stub = isStub(collection);
  const isOwn = !stub && collection.owner.id === viewerId;
  const saved = stub || collection.saved;
  const owner = ownerName(collection.owner.id, collection.owner.displayName);

  return (
    <div className="relative min-w-0">
      <Link to={`/collections/${collection.id}`} className="block">
        <div className="overflow-hidden rounded-card">
          {stub
            ? <CollectionCover collection={{ name: collection.name, coverRecipe: null }} className="aspect-4/3 w-full opacity-60" />
            : <CollectionCover collection={collection} className="aspect-4/3 w-full" />}
        </div>
        <h2 className="row-title mt-2 truncate">{collection.name}</h2>
        <p className="text-muted flex items-center gap-1 text-xs">
          {stub && <span className="truncate">{t("card.by", { name: owner })} · {t("card.unavailable")}</span>}
          {!stub && !isOwn && <span className="truncate">{t("card.by", { name: owner })} · {t("card.recipeCount", { count: collection.recipeCount })}</span>}
          {isOwn && (
            <>
              <span>{t("card.recipeCount", { count: collection.recipeCount })}</span>
              <span aria-hidden="true">·</span>
              <span className="meta-badge">
                {collection.visibility === "public" ? <Globe aria-hidden /> : <Lock aria-hidden />}
                {t(collection.visibility === "public" ? "card.public" : "card.private")}
              </span>
            </>
          )}
        </p>
      </Link>
      {onToggleSave && !stub && !isOwn && (
        <SaveToggle
          isSaved={saved}
          label={t(saved ? "card.unsaveCollection" : "card.saveCollection", { name: collection.name })}
          onToggle={() => onToggleSave(collection)}
        />
      )}
    </div>
  );
};
