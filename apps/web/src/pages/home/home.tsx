import type { Label } from "@risu/shared/label";
import type { FC } from "react";
import { useTranslation } from "react-i18next";
import { ErrorState } from "../../components/errorState/errorState";
import { Content } from "../../components/layouts/content";
import { RecipeItems } from "../../components/recipeItems/recipeItems";
import { RecipeItemsLoading } from "../../components/recipeItems/recipeItemsLoading";
import { useAuth } from "../../contexts/authContext";
import { useCategories } from "../../hooks/useCategories";
import { useLabels } from "../../hooks/useLabels";
import { useLibrary } from "../../hooks/useLibrary";
import { useRecipeView } from "../../hooks/useRecipeView";
import { HomeEmpty } from "./homeEmpty/homeEmpty";
import { RecipeCard } from "./recipeCard/recipeCard";
import { StubCard } from "./recipeCard/stubCard";
import { emptyKind, showsStubs } from "./recipeFilter/filterDisplay";
import { RecipeFilter } from "./recipeFilter/recipeFilter";
import { DEFAULT_FILTER } from "./recipeFilter/recipeFilterUrlUtils";
import { useRecipeFilter } from "./recipeFilter/useRecipeFilter";
import { useProgressiveList } from "./useProgressiveList";

const NO_LABELS: Label[] = [];

export const Home: FC = () => {
  const { user } = useAuth();
  const { recipes, stubs, isLoading, isError, retry } = useLibrary();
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
  const shownStubs = showsStubs(filterState.filter) ? stubs : [];
  const empty = isLoading
    ? undefined
    : emptyKind(recipes.length + stubs.length, filterState.result.length + shownStubs.length, filterState.filter);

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
      />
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
          <RecipeItems view={view}>
            {filterState.result.slice(0, list.count).map((recipe) => (
              <RecipeCard key={recipe.id} recipe={recipe} labels={labels} viewerId={user?.id} view={view} />
            ))}
            {/* Saved recipes that are gone come after the last recipe */}
            {!list.hasMore && shownStubs.map((stub) => <StubCard key={stub.id} stub={stub} view={view} />)}
          </RecipeItems>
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
