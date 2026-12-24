import type { Label } from "@risu/shared/label";
import type { FC, ReactNode } from "react";
import type { RecipeFilterState } from "./useRecipeFilter";
import type { RecipeView } from "@/hooks/useRecipeView";
import type { RecipeCategory } from "@/models/recipe";
import { useOverlayState } from "@heroui/react";
import { SlidersHorizontal } from "lucide-react";
import { useRef } from "react";
import { useTranslation } from "react-i18next";
import { ChipGroup } from "@/components/fields/chipGroup/chipGroup";
import { SearchBox } from "@/components/fields/searchBox/searchBox";
import { SearchFieldButton } from "@/components/fields/searchFieldButton/searchFieldButton";
import { CollectionsChip } from "@/components/lists/listLinks/collectionsChip";
import { CookLink } from "@/components/lists/listLinks/cookLink";
import { DiscoverLink } from "@/components/lists/listLinks/discoverLink";
import { ChipsLoading } from "@/components/loading/chipsLoading";
import { RecipeListLine } from "@/components/recipe/recipeItems/recipeListLine";
import { useBlurOnScroll } from "@/hooks/useBlurOnScroll";
import { categoryOption } from "@/utils/recipeUtils/categoryOption";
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
  /** While recipes are selected: stands in for the search field, and the chips that lead elsewhere are left out */
  selectionHeader?: ReactNode;
  /** The button that starts selecting recipes, for who can */
  selectButton?: ReactNode;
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
  selectionHeader,
  selectButton,
}) => {
  const { t } = useTranslation("home");
  const { filter, sort, result } = state;
  const sheet = useOverlayState();
  const isFiltering = hasSheetFilters(filter);
  const searchRef = useRef<HTMLDivElement>(null);
  useBlurOnScroll(searchRef);

  return (
    // No box around it: the header of a selection stays on screen as long as the list does
    <>
      {selectionHeader || (
        <div ref={searchRef} className="flex gap-2">
          <SearchBox className="min-w-0 flex-1" label={t("search.label")} placeholder={t("search.placeholder")} value={state.searchText} onChange={state.setSearchText}>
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
          </SearchBox>
          {isSignedIn && <DiscoverLink />}
        </div>
      )}
      {(!isEmpty || isSignedIn) && (isEmpty || isLoading
        ? (
            <div className="scroll-row flex gap-2 pb-1">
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
              leading={isSignedIn && !selectionHeader && <ViewChips />}
              options={[
                { id: ALL_CATEGORIES, label: t("categories.all") },
                ...(isSignedIn
                  ? [{ id: "source:mine", label: t("categories.mine") }, { id: "source:saved", label: t("categories.saved") }]
                  : []),
                ...allCategories.map(categoryOption),
              ]}
              value={chipSelection(filter)}
              onChange={(id) => state.setFilter(selectChip(filter, id))}
            />
          ))}
      {!isEmpty && (
        <RecipeListLine view={view} onViewChange={onViewChange} action={selectButton}>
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
    </>
  );
};
