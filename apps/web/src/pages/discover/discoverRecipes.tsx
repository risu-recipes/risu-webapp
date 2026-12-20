import type { FC } from "react";
import type { DiscoverFilter } from "../../utils/discover/discoverFilter";
import { useState } from "react";
import { listDiscover } from "../../api/discover";
import { CardGrid } from "../../components/cardGrid/cardGrid";
import { CardGridLoading } from "../../components/cardGrid/cardGridLoading";
import { ErrorState } from "../../components/errorState/errorState";
import { LoadMore } from "../../components/loadMore/loadMore";
import { useAuth } from "../../contexts/authContext";
import { useCategories } from "../../hooks/useCategories";
import { usePagedList } from "../../hooks/usePagedList";
import { toDiscoverQuery } from "../../utils/discover/discoverFilter";
import { withCategories } from "../../utils/recipeUtils/recipeCategories";
import { DiscoverEmpty } from "./discoverEmpty";
import { DiscoverRecipeCard } from "./discoverRecipeCard";

const PAGE_SIZE = 24;

interface DiscoverRecipesProps {
  filter: DiscoverFilter;
  onClear: () => void;
}

/** Public recipes, and the household's own for members of one, for the filter, a page at a time. */
export const DiscoverRecipes: FC<DiscoverRecipesProps> = ({ filter, onClear }) => {
  const { user } = useAuth();
  const addCategories = withCategories(useCategories());
  // Saved state changed in the sheet of a card: the list is not reloaded, so it is remembered here and wins over the loaded value
  const [savedChanges, setSavedChanges] = useState<Record<string, boolean>>({});
  const query = toDiscoverQuery(filter);
  const key = JSON.stringify(query);
  const list = usePagedList(key, (page, signal) => listDiscover({ ...query, page, pageSize: PAGE_SIZE }, signal));

  if (list.isError) return <ErrorState onRetry={list.retry} />;
  if (list.isLoading) return <CardGridLoading />;
  if (list.items.length === 0) {
    const isFiltered = Boolean(query.q || query.language || query.category);
    return <DiscoverEmpty kind={isFiltered ? "search" : "none"} search={filter.search.trim()} onClear={onClear} />;
  }
  return (
    <>
      <CardGrid>
        {list.items.map((recipe) => {
          const isSaved = savedChanges[recipe.id] ?? recipe.saved ?? false;
          // Household recipes of the household cannot be saved, only public ones
          const canSave = user !== null && recipe.owner.id !== user.id && recipe.visibility === "public";
          return (
            <DiscoverRecipeCard
              key={recipe.id}
              recipe={recipe}
              categories={addCategories(recipe).categories}
              isSaved={isSaved}
              onSavedChange={canSave ? (saved) => setSavedChanges((current) => ({ ...current, [recipe.id]: saved })) : undefined}
            />
          );
        })}
      </CardGrid>
      <LoadMore hasMore={list.hasMore} isLoading={list.isLoadingMore} onLoadMore={() => void list.loadMore()} />
    </>
  );
};
