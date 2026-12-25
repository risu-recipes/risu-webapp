import type { FC } from "react";
import { maxPublicCollectionsPageSize } from "@risu/shared/collection";
import { listPublicCollections } from "@/api/collections";
import { CollectionCard } from "@/components/collection/collectionCard/collectionCard";
import { CardGrid } from "@/components/lists/cardGrid/cardGrid";
import { CardGridLoading } from "@/components/lists/cardGrid/cardGridLoading";
import { LoadMore } from "@/components/lists/loadMore/loadMore";
import { ErrorState } from "@/components/states/errorState/errorState";
import { useAuth } from "@/contexts/authContext";
import { usePagedList } from "@/hooks/usePagedList";
import { DiscoverEmpty } from "./discoverEmpty";
import { useSaveToggles } from "./useSaveToggles";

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
  const list = usePagedList(`collections:${q ?? ""}`, { pageSize: PAGE_SIZE, maxPageSize: maxPublicCollectionsPageSize }, (page, pageSize, signal) => listPublicCollections({ q, page, pageSize }, signal));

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
