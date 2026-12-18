import type { FC } from "react";
import { listPublicCollections } from "../../api/collections";
import { CardGrid } from "../../components/cardGrid/cardGrid";
import { CardGridLoading } from "../../components/cardGrid/cardGridLoading";
import { CollectionCard } from "../../components/collectionCard/collectionCard";
import { ErrorState } from "../../components/errorState/errorState";
import { useAuth } from "../../contexts/authContext";
import { usePagedList } from "../../hooks/usePagedList";
import { useSaveToggles } from "../../hooks/useSaveToggles";
import { filterByName } from "../../utils/collections/collectionList";
import { DiscoverEmpty } from "./discoverEmpty";
import { LoadMore } from "./loadMore";

const PAGE_SIZE = 24;

interface DiscoverCollectionsProps {
  search: string;
  onClear: () => void;
}

/** Public collections, a page at a time; the search narrows the loaded ones by name, the server has no search for them. */
export const DiscoverCollections: FC<DiscoverCollectionsProps> = ({ search, onClear }) => {
  const { user } = useAuth();
  const toggles = useSaveToggles();
  const list = usePagedList("collections", (page, signal) => listPublicCollections({ page, pageSize: PAGE_SIZE }, signal));

  if (list.isError) return <ErrorState onRetry={list.retry} />;
  if (list.isLoading) return <CardGridLoading />;
  const shown = filterByName(list.items, search);
  const loadMore = <LoadMore hasMore={list.hasMore} isLoading={list.isLoadingMore} onLoadMore={() => void list.loadMore()} />;
  if (shown.length === 0) {
    // The name filter only sees the loaded pages, so a match can still be on a later one
    return (
      <>
        <DiscoverEmpty kind={search.trim() ? "search" : "collections"} search={search.trim()} onClear={onClear} />
        {loadMore}
      </>
    );
  }
  return (
    <>
      <CardGrid>
        {shown.map((collection) => (
          <CollectionCard
            key={collection.id}
            collection={{ ...collection, saved: toggles.isCollectionSaved(collection.id, collection.saved) }}
            viewerId={user?.id}
            onToggleSave={user ? () => void toggles.toggleCollection(collection.id, toggles.isCollectionSaved(collection.id, collection.saved)) : undefined}
          />
        ))}
      </CardGrid>
      {loadMore}
    </>
  );
};
