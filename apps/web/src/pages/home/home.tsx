import type { Label } from "@risu/shared/label";
import type { FC } from "react";
import { ErrorState } from "../../components/errorState/errorState";
import { Content } from "../../components/layouts/content";
import { useAuth } from "../../contexts/authContext";
import { useCategories } from "../../hooks/useCategories";
import { useLabels } from "../../hooks/useLabels";
import { useLibrary } from "../../hooks/useLibrary";
import { HomeEmpty } from "./homeEmpty/homeEmpty";
import { RecipeCard } from "./recipeCard/recipeCard";
import { RecipeCardLoader } from "./recipeCard/recipeCardLoader";
import { StubCard } from "./recipeCard/stubCard";
import { emptyKind, showsStubs } from "./recipeFilter/filterDisplay";
import { RecipeFilter } from "./recipeFilter/recipeFilter";
import { DEFAULT_FILTER } from "./recipeFilter/recipeFilterUrlUtils";
import { useRecipeFilter } from "./recipeFilter/useRecipeFilter";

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
  const shownStubs = showsStubs(filterState.filter) ? stubs : [];
  const empty = isLoading
    ? undefined
    : emptyKind(recipes.length + stubs.length, filterState.result.length + shownStubs.length, filterState.filter);

  if (isError) {
    return <ErrorState onRetry={retry} />;
  }

  return (
    <Content>
      <RecipeFilter
        state={filterState}
        allCategories={categories}
        isLoading={isLoading}
        labels={labels}
        isSignedIn={user !== null}
        stubCount={shownStubs.length}
        isEmpty={empty === "none"}
      />
      {empty ? (
        <HomeEmpty
          kind={empty}
          search={filterState.filter.search}
          canAdd={user !== null}
          onClearSearch={() => filterState.setSearchText("")}
          onResetFilters={() => filterState.setFilter({ ...DEFAULT_FILTER })}
        />
      ) : (
        <div className="grid grid-cols-2 gap-x-3 gap-y-3.5 sm:grid-cols-3 md:grid-cols-4">
          {isLoading
            ? Array.from({ length: 12 }).map((_, index) => (
                <RecipeCardLoader key={index} />
              ))
            : [
                ...filterState.result.map((recipe) => (
                  <RecipeCard key={recipe.id} recipe={recipe} labels={labels} viewerId={user?.id} />
                )),
                ...shownStubs.map((stub) => <StubCard key={stub.id} stub={stub} />),
              ]}
        </div>
      )}
    </Content>
  );
};
