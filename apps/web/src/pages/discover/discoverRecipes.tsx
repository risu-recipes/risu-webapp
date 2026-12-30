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
import { discoverRecipeKey } from "@/utils/recipeUtils/discoverRecipe";
import { withCategories } from "@/utils/recipeUtils/recipeCategories";
import { CommunityRecipeCard } from "./communityRecipeCard";
import { DiscoverEmpty } from "./discoverEmpty";
import { effectiveSort, isDiscoverFiltered, toDiscoverQuery } from "./discoverFilter";
import { DiscoverRecipeCard } from "./discoverRecipeCard";

const PAGE_SIZE = 24;

interface DiscoverRecipesProps {
  filter: DiscoverFilter;
  onClear: () => void;
}

/** Includes community servers and, for members, the household's own */
export const DiscoverRecipes: FC<DiscoverRecipesProps> = ({ filter, onClear }) => {
  const { t } = useTranslation("community");
  const { user } = useAuth();
  const [view, setView] = useRecipeView();
  const addCategories = withCategories(useCategories());
  // The list is not reloaded after saving in a card's sheet, so changes are kept here and win
  const [savedChanges, setSavedChanges] = useState<Record<string, boolean>>({});
  const query = toDiscoverQuery(filter);
  const key = JSON.stringify(query);
  const list = usePagedList(key, { pageSize: PAGE_SIZE, maxPageSize: maxRecipePageSize }, (page, pageSize, signal) => listDiscover({ ...query, page, pageSize }, signal));

  if (list.isError) return <ErrorState onRetry={list.retry} />;
  if (!list.isLoading && list.items.length === 0) {
    return <DiscoverEmpty kind={isDiscoverFiltered(filter) ? "search" : "none"} search={filter.search.trim()} onClear={onClear} />;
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
              return <CommunityRecipeCard key={discoverRecipeKey(recipe)} view={view} recipe={recipe} categories={addCategories(recipe).categories} />;
            }
            const isSaved = savedChanges[recipe.id] ?? recipe.saved ?? false;
            // Household recipes cannot be saved, only public ones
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
