import type { FC } from "react";
import type { PickedRecipe } from "../useEntryActions";
import type { useSlotIdeas } from "./useSlotIdeas";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { SearchBox } from "@/components/fields/searchBox/searchBox";
import { PhotoRowsLoading } from "@/components/loading/photoRowsLoading";
import { SectionError } from "@/components/states/sectionError/sectionError";
import { useLibrary } from "@/hooks/useLibrary";
import { discoverRecipeKey } from "@/utils/recipeUtils/discoverRecipe";
import { searchRecipes } from "@/utils/recipeUtils/searchRecipes";
import { PickerFacts } from "./pickerFacts";
import { PickerRow } from "./pickerRow";
import { SlotIdeas } from "./slotIdeas";
import { useDiscoverSearch } from "./useDiscoverSearch";

interface RecipePickerProps {
  slotIdeas: ReturnType<typeof useSlotIdeas>;
  /** A household plan: private recipes can't be picked */
  isShared: boolean;
  isPending: boolean;
  onPick: (picked: PickedRecipe) => void;
}

/** While searching only matches show; placeholders until all is loaded, so nothing moves under the finger */
export const RecipePicker: FC<RecipePickerProps> = ({ slotIdeas, isShared, isPending, onPick }) => {
  const { t } = useTranslation("mealPlan");
  const { recipes, isLoading, isError, retry } = useLibrary();
  const [text, setText] = useState("");
  const found = searchRecipes(recipes, text, isShared);
  const isSearching = text.trim() !== "";
  const libraryIds = useMemo(() => new Set(recipes.map(({ id }) => id)), [recipes]);
  const discover = useDiscoverSearch(text, libraryIds);
  return (
    <div className="flex flex-col gap-3">
      <SearchBox label={t("picker.search")} value={text} onChange={setText} />
      {isLoading || (!slotIdeas.ideas && !isSearching) ? (
        <PhotoRowsLoading count={8} />
      ) : (
        <>
          <SlotIdeas slotIdeas={slotIdeas} isHidden={isSearching} isPending={isPending} onPick={onPick} />
          {isError ? (
            <SectionError variant="plain" onRetry={retry} />
          ) : found.length > 0 ? (
            <ul className="flex flex-col" aria-label={t("picker.results")}>
              {found.map(({ recipe, isPrivate }) => (
                <PickerRow
                  key={recipe.id}
                  recipe={recipe}
                  isDisabled={isPending || isPrivate}
                  onPick={onPick}
                  line={isPrivate ? <span className="hint block">{t("picker.privateHint")}</span> : <PickerFacts recipe={recipe} />}
                />
              ))}
            </ul>
          ) : (
            !discover.isLoading && discover.found.length === 0 && <p className="hint px-1">{t("picker.none")}</p>
          )}
          {discover.found.length > 0 && (
            <section className="flex flex-col gap-1">
              <h3 className="section-label px-1">{t("picker.discover")}</h3>
              <ul className="flex flex-col" aria-label={t("picker.discover")}>
                {discover.found.map((recipe) => <PickerRow key={discoverRecipeKey(recipe)} recipe={recipe} isDisabled={isPending} onPick={onPick} line={<PickerFacts recipe={recipe} />} />)}
              </ul>
            </section>
          )}
        </>
      )}
    </div>
  );
};
