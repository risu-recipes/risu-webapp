import type { FC } from "react";
import { listPublicCollections } from "../../api/collections";
import { CardGrid } from "../../components/cardGrid/cardGrid";
import { CardGridLoading } from "../../components/cardGrid/cardGridLoading";
import { CollectionCard } from "../../components/collectionCard/collectionCard";
import { ErrorState } from "../../components/errorState/errorState";
import { LoadMore } from "../../components/loadMore/loadMore";
import { useAuth } from "../../contexts/authContext";
import { usePagedList } from "../../hooks/usePagedList";
import { useSaveToggles } from "../../hooks/useSaveToggles";
import { DiscoverEmpty } from "./discoverEmpty";

const PAGE_SIZE = 24;

interface DiscoverCollectionsProps {
  /** The settled search text; the server narrows by name */
  search: string;
  onClear: () => void;
}

/** Public collections whose name holds the search, a page at a time. */
export const DiscoverCollections: FC<DiscoverCollectionsProps> = ({ search, onClear }) => {
  const { user } = useAuth();
  const toggles = useSaveToggles();
  const q = search.trim() || undefined;
  const list = usePagedList(`collections:${q ?? ""}`, (page, signal) => listPublicCollections({ q, page, pageSize: PAGE_SIZE }, signal));

  if (list.isError) return <ErrorState onRetry={list.retry} />;
  if (list.isLoading) return <CardGridLoading />;
  if (list.items.length === 0) return <DiscoverEmpty kind={q ? "search" : "collections"} search={q ?? ""} onClear={onClear} />;
  return (
    <>
      <CardGrid>
        {list.items.map((collection) => (
          <CollectionCard
            key={collection.id}
            collection={{ ...collection, saved: toggles.isCollectionSaved(collection.id, collection.saved) }}
            viewerId={user?.id}
            onToggleSave={user ? () => void toggles.toggleCollection(collection.id, toggles.isCollectionSaved(collection.id, collection.saved)) : undefined}
          />
        ))}
      </CardGrid>
      <LoadMore hasMore={list.hasMore} isLoading={list.isLoadingMore} onLoadMore={() => void list.loadMore()} />
    </>
  );
};
