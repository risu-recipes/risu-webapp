import type { Label } from "@risu/shared/label";
import type { FC } from "react";
import type { RecipeView } from "../../../hooks/useRecipeView";
import type { RecipeCategory } from "../../../models/recipe";
import type { RecipeFilterState } from "./useRecipeFilter";
import { SearchField, useOverlayState } from "@heroui/react";
import { SlidersHorizontal } from "lucide-react";
import { useRef } from "react";
import { useTranslation } from "react-i18next";
import { ChipGroup } from "../../../components/chipGroup/chipGroup";
import { ChipsLoading } from "../../../components/loading/chipsLoading";
import { RecipeListLine } from "../../../components/recipeItems/recipeListLine";
import { SearchFieldButton } from "../../../components/searchFieldButton/searchFieldButton";
import { useBlurOnScroll } from "../../../hooks/useBlurOnScroll";
import { CollectionsChip } from "../../collections/collectionsChip";
import { DiscoverLink } from "../../discover/discoverLink";
import { CookLink } from "../../whatCanICook/cookLink";
import { ALL_CATEGORIES, chipSelection, formatRecipeCount, hasSheetFilters, selectChip } from "./filterDisplay";
import { FilterSheet } from "./filterSheet/filterSheet";
import { findSortPreset } from "./sortPresets";

interface RecipeFilterProps {
  state: RecipeFilterState;
  allCategories: RecipeCategory[];
  isLoading: boolean;
  /** The labels the viewer can filter by. */
  labels: Label[];
  /** Whether the viewer has recipes of their own to tell apart by who can see them. */
  isSignedIn: boolean;
  /** Saved recipes that are gone and shown after the others; they count too. */
  stubCount: number;
  /** There are no recipes at all: only the search is shown. */
  isEmpty: boolean;
  view: RecipeView;
  onViewChange: (view: RecipeView) => void;
}

/** The chips before the categories that lead to the collections and to "What can I cook?" */
const ViewChips: FC = () => (
  <>
    <CollectionsChip isSelected={false} />
    <CookLink from="mine" />
  </>
);

export const RecipeFilter: FC<RecipeFilterProps> = ({
  state,
  allCategories,
  isLoading,
  labels,
  isSignedIn,
  stubCount,
  isEmpty,
  view,
  onViewChange,
}) => {
  const { t } = useTranslation("home");
  const { filter, sort, result } = state;
  const sheet = useOverlayState();
  const isFiltering = hasSheetFilters(filter);
  const searchRef = useRef<HTMLDivElement>(null);
  useBlurOnScroll(searchRef);

  return (
    <div className="flex flex-col gap-3">
      <div ref={searchRef} className="flex gap-2">
        <SearchField
          fullWidth
          className="min-w-0 flex-1"
          aria-label={t("search.label")}
          value={state.searchText}
          onChange={state.setSearchText}
        >
          <SearchField.Group>
            <SearchField.SearchIcon />
            <SearchField.Input className="min-w-0" placeholder={t("search.placeholder")} />
            <SearchField.ClearButton />
            <SearchFieldButton
              className="relative me-1 shrink-0"
              isIconOnly
              size="sm"
              variant="ghost"
              aria-label={isFiltering ? t("search.filterAndSortActive") : t("search.filterAndSort")}
              onPress={sheet.open}
            >
              <SlidersHorizontal />
              {isFiltering && <span className="filter-active-dot" data-testid="filter-active-dot" aria-hidden />}
            </SearchFieldButton>
          </SearchField.Group>
        </SearchField>
        {isSignedIn && <DiscoverLink />}
      </div>
      {(!isEmpty || isSignedIn) && (isEmpty || isLoading
        ? (
            <div className="scroll-row -mx-5 flex gap-2 px-5 pb-1">
              {isSignedIn && <div className="flex shrink-0"><ViewChips /></div>}
              {isEmpty ? null : <ChipsLoading />}
            </div>
          )
        : (
            <ChipGroup
              selectionMode="single"
              layout="scroll"
              isLabelHidden
              label={t("categories.label")}
              leading={isSignedIn && <ViewChips />}
              options={[
                { id: ALL_CATEGORIES, label: t("categories.all") },
                ...(isSignedIn
                  ? [{ id: "source:mine", label: t("categories.mine") }, { id: "source:saved", label: t("categories.saved") }]
                  : []),
                ...allCategories.map((category) => ({ id: category.id, label: category.name })),
              ]}
              value={chipSelection(filter)}
              onChange={(id) => state.setFilter(selectChip(filter, id))}
            />
          ))}
      {!isEmpty && (
        <RecipeListLine view={view} onViewChange={onViewChange}>
          {formatRecipeCount(result.length + stubCount)} ·{" "}
          {findSortPreset(sort)?.summary ?? t("sort.custom")}
        </RecipeListLine>
      )}
      <FilterSheet
        isOpen={sheet.isOpen}
        onOpenChange={sheet.setOpen}
        filter={filter}
        setFilter={state.setFilter}
        sort={sort}
        setSort={state.setSort}
        onReset={state.reset}
        resultCount={result.length}
        labels={labels}
        showVisibility={isSignedIn}
      />
    </div>
  );
};
