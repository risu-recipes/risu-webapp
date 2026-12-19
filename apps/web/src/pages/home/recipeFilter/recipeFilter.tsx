import type { Label } from "@risu/shared/label";
import type { FC } from "react";
import type { RecipeCategory } from "../../../models/recipe";
import type { RecipeFilterState } from "./useRecipeFilter";
import {
  SearchField,
  ToggleButton,
  ToggleButtonGroup,
  useOverlayState,
} from "@heroui/react";
import { SlidersHorizontal } from "lucide-react";
import { useRef } from "react";
import { useTranslation } from "react-i18next";
import { ChipsLoading } from "../../../components/loading/chipsLoading";
import { SearchFieldButton } from "../../../components/searchFieldButton/searchFieldButton";
import { useBlurOnScroll } from "../../../hooks/useBlurOnScroll";
import { CollectionsChip } from "../../collections/collectionsChip";
import { DiscoverLink } from "../../discover/discoverLink";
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
}

export const RecipeFilter: FC<RecipeFilterProps> = ({
  state,
  allCategories,
  isLoading,
  labels,
  isSignedIn,
  stubCount,
  isEmpty,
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
      {(!isEmpty || isSignedIn) && (
        <div className="-mx-5 flex gap-2 overflow-x-auto px-5 pb-1">
          {isSignedIn && <CollectionsChip isSelected={false} />}
          {isEmpty ? null : isLoading ? (
            <ChipsLoading />
          ) : (
            <ToggleButtonGroup
              isDetached
              aria-label={t("categories.label")}
              selectionMode="single"
              disallowEmptySelection
              className="w-max"
              selectedKeys={[chipSelection(filter)]}
              onSelectionChange={(keys) => {
                const [id] = [...keys];
                if (id !== undefined) state.setFilter(selectChip(filter, String(id)));
              }}
            >
              <ToggleButton id={ALL_CATEGORIES}>{t("categories.all")}</ToggleButton>
              {isSignedIn && <ToggleButton id="source:mine">{t("categories.mine")}</ToggleButton>}
              {isSignedIn && <ToggleButton id="source:saved">{t("categories.saved")}</ToggleButton>}
              {allCategories.map((category) => (
                <ToggleButton key={category.id} id={category.id}>
                  {category.name}
                </ToggleButton>
              ))}
            </ToggleButtonGroup>
          )}
        </div>
      )}
      {!isEmpty && (
        <p className="text-muted text-xs">
          {formatRecipeCount(result.length + stubCount)} ·{" "}
          {findSortPreset(sort)?.summary ?? t("sort.custom")}
        </p>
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
