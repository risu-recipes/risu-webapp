import type { FC } from "react";
import type { DiscoverFilter } from "../../utils/discover/discoverFilter";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { listDiscover } from "../../api/discover";
import { ErrorState } from "../../components/errorState/errorState";
import { LoadMore } from "../../components/loadMore/loadMore";
import { RecipeItems } from "../../components/recipeItems/recipeItems";
import { RecipeItemsLoading } from "../../components/recipeItems/recipeItemsLoading";
import { RecipeListLine } from "../../components/recipeItems/recipeListLine";
import { useAuth } from "../../contexts/authContext";
import { useCategories } from "../../hooks/useCategories";
import { usePagedList } from "../../hooks/usePagedList";
import { useRecipeView } from "../../hooks/useRecipeView";
import { effectiveSort, toDiscoverQuery } from "../../utils/discover/discoverFilter";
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
  const { t } = useTranslation("community");
  const { user } = useAuth();
  const [view, setView] = useRecipeView();
  const addCategories = withCategories(useCategories());
  // Saved state changed in the sheet of a card: the list is not reloaded, so it is remembered here and wins over the loaded value
  const [savedChanges, setSavedChanges] = useState<Record<string, boolean>>({});
  const query = toDiscoverQuery(filter);
  const key = JSON.stringify(query);
  const list = usePagedList(key, (page, signal) => listDiscover({ ...query, page, pageSize: PAGE_SIZE }, signal));

  if (list.isError) return <ErrorState onRetry={list.retry} />;
  if (!list.isLoading && list.items.length === 0) {
    const isFiltered = Boolean(query.q || query.language || query.category);
    return <DiscoverEmpty kind={isFiltered ? "search" : "none"} search={filter.search.trim()} onClear={onClear} />;
  }
  return (
    <>
      <RecipeListLine view={view} onViewChange={setView}>
        {/* The number is not known yet while it loads; the line keeps its place */}
        {list.isLoading ? "\u00A0" : `${t("card.recipeCount", { count: list.total })} · ${t(`discover.sorted.${effectiveSort(filter)}`)}`}
      </RecipeListLine>
      {list.isLoading ? <RecipeItemsLoading view={view} /> : (
        <RecipeItems view={view}>
          {list.items.map((recipe) => {
            const isSaved = savedChanges[recipe.id] ?? recipe.saved ?? false;
            // Household recipes of the household cannot be saved, only public ones
            const canSave = user !== null && recipe.owner.id !== user.id && recipe.visibility === "public";
            return (
              <DiscoverRecipeCard
                key={recipe.id}
                view={view}
                recipe={recipe}
                categories={addCategories(recipe).categories}
                isSaved={isSaved}
                onSavedChange={canSave ? (saved) => setSavedChanges((current) => ({ ...current, [recipe.id]: saved })) : undefined}
              />
            );
          })}
        </RecipeItems>
      )}
      <LoadMore hasMore={list.hasMore} isLoading={list.isLoadingMore} onLoadMore={() => void list.loadMore()} />
    </>
  );
};
