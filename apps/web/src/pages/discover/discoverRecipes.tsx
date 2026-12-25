import type { FC } from "react";
import type { DiscoverFilter } from "./discoverFilter";
import { isCommunityRecipe } from "@risu/shared/community";
import { maxRecipePageSize } from "@risu/shared/recipe";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { listDiscover } from "@/api/discover";
import { LoadMore } from "@/components/lists/loadMore/loadMore";
import { RecipeItems } from "@/components/recipe/recipeItems/recipeItems";
import { RecipeItemsLoading } from "@/components/recipe/recipeItems/recipeItemsLoading";
import { RecipeListLine } from "@/components/recipe/recipeItems/recipeListLine";
import { ErrorState } from "@/components/states/errorState/errorState";
import { useAuth } from "@/contexts/authContext";
import { useCategories } from "@/hooks/useCategories";
import { usePagedList } from "@/hooks/usePagedList";
import { useRecipeView } from "@/hooks/useRecipeView";
import { withCategories } from "@/utils/recipeUtils/recipeCategories";
import { CommunityRecipeCard } from "./communityRecipeCard";
import { DiscoverEmpty } from "./discoverEmpty";
import { effectiveSort, toDiscoverQuery } from "./discoverFilter";
import { DiscoverRecipeCard } from "./discoverRecipeCard";

const PAGE_SIZE = 24;

interface DiscoverRecipesProps {
  filter: DiscoverFilter;
  onClear: () => void;
}

/** Public recipes of this server and the ones it is in a community with, and the household's own for members of one, for the filter, a page at a time. */
export const DiscoverRecipes: FC<DiscoverRecipesProps> = ({ filter, onClear }) => {
  const { t } = useTranslation("community");
  const { user } = useAuth();
  const [view, setView] = useRecipeView();
  const addCategories = withCategories(useCategories());
  // Saved state changed in the sheet of a card: the list is not reloaded, so it is remembered here and wins over the loaded value
  const [savedChanges, setSavedChanges] = useState<Record<string, boolean>>({});
  const query = toDiscoverQuery(filter);
  const key = JSON.stringify(query);
  const list = usePagedList(key, { pageSize: PAGE_SIZE, maxPageSize: maxRecipePageSize }, (page, pageSize, signal) => listDiscover({ ...query, page, pageSize }, signal));

  if (list.isError) return <ErrorState onRetry={list.retry} />;
  if (!list.isLoading && list.items.length === 0) {
    const isFiltered = Boolean(query.q || query.language || query.category || filter.from);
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
            if (isCommunityRecipe(recipe)) {
              return <CommunityRecipeCard key={`${recipe.server.key}/${recipe.id}`} view={view} recipe={recipe} categories={addCategories(recipe).categories} />;
            }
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
