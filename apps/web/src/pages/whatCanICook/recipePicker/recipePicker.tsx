import type { FC } from "react";
import type { RecipeOverview } from "../../../models/recipe";
import { SearchField } from "@heroui/react";
import { useRef } from "react";
import { useTranslation } from "react-i18next";
import { PhotoTilesLoading } from "../../../components/loading/photoTilesLoading";
import { SectionError } from "../../../components/sectionError/sectionError";
import { useBlurOnScroll } from "../../../hooks/useBlurOnScroll";
import { useLibrary } from "../../../hooks/useLibrary";
import { useUrlSearchText } from "../../../hooks/useUrlSearchText";
import { useProgressiveList } from "../../home/useProgressiveList";
import { toggled } from "../findParams";
import { recipesToPick } from "./recipesToPick";
import { RecipeToggle } from "./recipeToggle";

interface RecipePickerProps {
  picked: readonly string[];
  onPick: (change: (picks: string[]) => string[]) => void;
  /** Recipes picked since the page opened, which may be someone else's (from "See all" on their page) */
  seen: RecipeOverview[];
  /** The ids picked when the picker opened */
  first: readonly string[];
  /** False while the server has not told yet which of the picks are there */
  isChecked: boolean;
  search: string;
  onSearch: (search: string) => void;
}

/** The viewer's library as small pictures to tap, and a search in it */
export const RecipePicker: FC<RecipePickerProps> = ({ picked, onPick, seen, first, isChecked, search, onSearch }) => {
  const { t } = useTranslation("find");
  const { recipes, isLoading, isError, retry } = useLibrary();
  const { searchText, setSearchText } = useUrlSearchText(search, onSearch);
  const searchRef = useRef<HTMLDivElement>(null);
  useBlurOnScroll(searchRef);
  const shown = recipesToPick(recipes, { seen, first }, search);
  // Someone else's picked recipe comes before the library, which would move under the finger when it arrived later
  const isWaiting = isLoading || (!isChecked && picked.some((id) => !recipes.some((recipe) => recipe.id === id)));
  const list = useProgressiveList(shown.length, search);

  if (isError) return <SectionError message={t("like.libraryFailed")} onRetry={retry} />;
  return (
    <>
      <div ref={searchRef}>
        <SearchField fullWidth aria-label={t("like.search")} value={searchText} onChange={setSearchText}>
          <SearchField.Group>
            <SearchField.SearchIcon />
            <SearchField.Input placeholder={t("like.search")} />
            <SearchField.ClearButton />
          </SearchField.Group>
        </SearchField>
      </div>
      {isWaiting ? (
        <PhotoTilesLoading />
      ) : shown.length === 0 ? (
        <p className="hint">{search ? t("like.noneFound", { search }) : t("like.noRecipes")}</p>
      ) : (
        <section aria-labelledby="like-heading" className="flex flex-col gap-2.5">
          <h2 id="like-heading" className="section-label">{t("like.heading")}</h2>
          <ul className="grid grid-cols-3 gap-x-3 gap-y-4">
            {shown.slice(0, list.count).map((recipe) => (
              <li key={recipe.id} className="min-w-0">
                <RecipeToggle recipe={recipe} isPicked={picked.includes(recipe.id)} onToggle={() => onPick((picks) => toggled(picks, recipe.id))} />
              </li>
            ))}
          </ul>
          {list.hasMore && <div ref={list.sentinelRef} aria-hidden="true" />}
        </section>
      )}
    </>
  );
};
