import type { CollectionListItem } from "@risu/shared/collection";
import type { FC } from "react";
import type { SelectCheckState } from "@/components/lists/selection/selectCheck";
import { centredPosition } from "@risu/shared/image";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { VisibilityBadge } from "@/components/badges/visibilityBadge/visibilityBadge";
import { SaveToggle } from "@/components/buttons/saveToggle/saveToggle";
import { SelectCheck } from "@/components/lists/selection/selectCheck";
import { isStub } from "@/utils/collections/collectionList";
import { ownerName } from "@/utils/ownerName";
import { CollectionCover } from "../collectionCover/collectionCover";

interface CollectionCardProps {
  collection: CollectionListItem;
  /** Whose collections are not named; the card says "by <name>" for everyone else's. */
  viewerId?: string;
  /** Shown on someone else's collection; without it there is no save button (visitors cannot save). */
  onToggleSave?: (collection: CollectionListItem) => void;
  /** While collections are selected: a tap selects the collection instead of opening it */
  check?: SelectCheckState;
}

/** Cover, name and who it is by of a collection, with a save button on other people's. */
export const CollectionCard: FC<CollectionCardProps> = ({ collection, viewerId, onToggleSave, check }) => {
  const { t } = useTranslation("community");
  const stub = isStub(collection);
  const isOwn = !stub && collection.owner.id === viewerId;
  const saved = stub || collection.saved;
  const owner = ownerName(collection.owner.id, collection.owner.displayName);

  const cover = (
    <span className="block overflow-hidden rounded-card">
      {stub
        ? <CollectionCover collection={{ id: collection.id, name: collection.name, hasCover: false, coverPosition: centredPosition, imageVersion: 0, coverRecipe: null }} className="aspect-4/3 w-full opacity-60" />
        : <CollectionCover collection={collection} className="aspect-4/3 w-full" />}
    </span>
  );
  const facts = (
    <span className="text-muted flex items-center gap-1 text-xs">
      {stub && <span className="truncate">{t("card.by", { name: owner })} · {t("card.unavailable")}</span>}
      {!stub && !isOwn && <span className="truncate">{t("card.by", { name: owner })} · {t("card.recipeCount", { count: collection.recipeCount })}</span>}
      {!stub && !isOwn && collection.visibility === "household" && <VisibilityBadge iconOnly visibility="household" />}
      {isOwn && (
        <>
          <span>{t("card.recipeCount", { count: collection.recipeCount })}</span>
          <span aria-hidden="true">·</span>
          <VisibilityBadge visibility={collection.visibility} />
        </>
      )}
    </span>
  );

  if (check) {
    return (
      <div className="min-w-0" data-select-id={collection.id}>
        <SelectCheck id={collection.id} name={collection.name} view="card" photo={cover} {...check}>
          <span className="row-title select-check__title truncate">{collection.name}</span>
          {facts}
        </SelectCheck>
      </div>
    );
  }

  return (
    <div className="relative min-w-0" data-select-id={collection.id}>
      <Link to={`/collections/${collection.id}`} className="block">
        {cover}
        <h2 className="row-title mt-2 truncate">{collection.name}</h2>
        {facts}
      </Link>
      {onToggleSave && !stub && !isOwn && collection.visibility === "public" && (
        <SaveToggle
          isSaved={saved}
          label={t(saved ? "card.unsaveCollection" : "card.saveCollection", { name: collection.name })}
          onToggle={() => onToggleSave(collection)}
        />
      )}
    </div>
  );
};
