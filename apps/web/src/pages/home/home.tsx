import type { Label } from "@risu/shared/label";
import type { FC } from "react";
import { useEffect } from "react";
import { useTranslation } from "react-i18next";
import { Content } from "@/components/layouts/content";
import { RecipeCard } from "@/components/recipe/recipeCard/recipeCard";
import { RecipeItems } from "@/components/recipe/recipeItems/recipeItems";
import { RecipeItemsLoading } from "@/components/recipe/recipeItems/recipeItemsLoading";
import { ErrorState } from "@/components/states/errorState/errorState";
import { useAuth } from "@/contexts/authContext";
import { useCategories } from "@/hooks/useCategories";
import { useLabels } from "@/hooks/useLabels";
import { useLibrary } from "@/hooks/useLibrary";
import { useLongPress } from "@/hooks/useLongPress";
import { useProgressiveList } from "@/hooks/useProgressiveList";
import { useRecipeView } from "@/hooks/useRecipeView";
import { HomeEmpty } from "./homeEmpty/homeEmpty";
import { emptyKind, showsStubs } from "./recipeFilter/filterDisplay";
import { RecipeFilter } from "./recipeFilter/recipeFilter";
import { DEFAULT_FILTER } from "./recipeFilter/recipeFilterUrlUtils";
import { useRecipeFilter } from "./recipeFilter/useRecipeFilter";
import { SelectButton } from "./selection/selectButton";
import { SelectionBar } from "./selection/selectionBar";
import { SelectionHeader } from "./selection/selectionHeader";
import { useFocusHandover } from "./selection/useFocusHandover";
import { useRecipeSelection } from "./selection/useRecipeSelection";
import { StubCard } from "./stubCard";

const NO_LABELS: Label[] = [];

export const Home: FC = () => {
  const { user } = useAuth();
  const { recipes, stubs, isLoading, isError, retry, reload } = useLibrary();
  const categories = useCategories();
  const { labels: allLabels, isLoading: labelsLoading } = useLabels();
  // Labels are personal; visitors have none
  const labels = user ? allLabels : NO_LABELS;
  const filterState = useRecipeFilter(recipes, categories, labels, user?.id, {
    labels: user !== null && (labelsLoading || labels.length > 0),
    visibility: user !== null,
    source: user !== null,
  });
  const { t } = useTranslation("home");
  const [view, setView] = useRecipeView();
  const list = useProgressiveList(filterState.result.length, JSON.stringify(filterState.filter));
  const selection = useRecipeSelection(recipes, filterState.result, user !== null);
  const { isSelecting, end: endSelecting } = selection;
  const { startRef, stopRef } = useFocusHandover(isSelecting);
  const longPress = useLongPress((target) => {
    const recipeId = target.closest<HTMLElement>("[data-recipe-id]")?.dataset.recipeId;
    if (recipeId) (isSelecting ? selection.toggle : selection.start)(recipeId);
  });
  // There is nothing to do with a recipe that is gone, so it cannot be selected
  const shownStubs = showsStubs(filterState.filter) && !isSelecting ? stubs : [];
  const empty = isLoading
    ? undefined
    : emptyKind(recipes.length + stubs.length, filterState.result.length + shownStubs.length, filterState.filter);

  // The page that says so has no bar to leave the selection with
  useEffect(() => {
    if (isError) endSelecting();
  }, [isError, endSelecting]);

  if (isError) {
    return <ErrorState onRetry={retry} />;
  }

  return (
    <Content pageFooter>
      <RecipeFilter
        state={filterState}
        allCategories={categories}
        isLoading={isLoading}
        labels={labels}
        isSignedIn={user !== null}
        stubCount={shownStubs.length}
        isEmpty={empty === "none"}
        view={view}
        onViewChange={setView}
        selectionHeader={isSelecting && <SelectionHeader selection={selection} stopRef={stopRef} />}
        selectButton={user !== null && !isSelecting && filterState.result.length > 0 && <SelectButton buttonRef={startRef} onPress={() => selection.start()} />}
      />
      {/* Before the list, so the keyboard does not have to go through all of it to get there */}
      {isSelecting && <SelectionBar selection={selection} viewerId={user?.id} reload={reload} />}
      {empty ? (
        <HomeEmpty
          kind={empty}
          search={filterState.filter.search}
          canAdd={user !== null}
          onClearSearch={() => filterState.setSearchText("")}
          onResetFilters={() => filterState.setFilter({ ...DEFAULT_FILTER })}
        />
      ) : isLoading ? (
        <RecipeItemsLoading view={view} />
      ) : (
        <>
          <div className="long-press-area" {...(user && longPress)}>
            <RecipeItems view={view}>
              {filterState.result.slice(0, list.count).map((recipe) => (
                <RecipeCard
                  key={recipe.id}
                  recipe={recipe}
                  labels={labels}
                  viewerId={user?.id}
                  view={view}
                  onToggle={isSelecting ? selection.toggle : undefined}
                  isSelected={selection.isSelected(recipe.id)}
                />
              ))}
              {/* Saved recipes that are gone come after the last recipe */}
              {!list.hasMore && shownStubs.map((stub) => <StubCard key={stub.id} stub={stub} view={view} />)}
            </RecipeItems>
          </div>
          {list.hasMore && (
            <>
              <div ref={list.sentinelRef} aria-hidden="true" />
              <p role="status" className="sr-only">
                {t("loadedCount", { shown: list.count, count: filterState.result.length })}
              </p>
            </>
          )}
        </>
      )}
    </Content>
  );
};
