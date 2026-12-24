import type { FC } from "react";
import type { useSlotIdeas } from "./useSlotIdeas";
import { Button, SearchField } from "@heroui/react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { PhotoRowsLoading } from "../../../components/loading/photoRowsLoading";
import { RecipePhoto } from "../../../components/recipePhoto/recipePhoto";
import { useLibrary } from "../../../hooks/useLibrary";
import { getTotalTime } from "../../../utils/recipeUtils/recipeHelpers";
import { formatSetDuration } from "../../../utils/recipeUtils/recipeLabels";
import { searchRecipes } from "../utils/searchRecipes";
import { SlotIdeas } from "./slotIdeas";

interface RecipePickerProps {
  /** What to offer for the slot above all recipes */
  slotIdeas: ReturnType<typeof useSlotIdeas>;
  /** A household plan: private recipes can't be picked */
  isShared: boolean;
  isPending: boolean;
  onPick: (recipeId: string) => void;
}

/**
 * Search field, then the recipes that fit the slot's rules, the ones that use up what the days before buy, and all
 * recipes of the library (own, saved, household); pressing one picks it. While searching only the matches of the
 * search show. Placeholders stand in until everything is there, so nothing moves under the finger.
 */
export const RecipePicker: FC<RecipePickerProps> = ({ slotIdeas, isShared, isPending, onPick }) => {
  const { t } = useTranslation("mealPlan");
  const { recipes, isLoading } = useLibrary();
  const [text, setText] = useState("");
  const found = searchRecipes(recipes, text, isShared);
  const isSearching = text.trim() !== "";
  return (
    <div className="flex flex-col gap-3">
      <SearchField fullWidth aria-label={t("picker.search")} value={text} onChange={setText}>
        <SearchField.Group>
          <SearchField.SearchIcon />
          <SearchField.Input placeholder={t("picker.search")} />
          <SearchField.ClearButton />
        </SearchField.Group>
      </SearchField>
      {isLoading || (!slotIdeas.ideas && !isSearching) ? (
        <PhotoRowsLoading count={8} />
      ) : (
        <>
          <SlotIdeas slotIdeas={slotIdeas} isHidden={isSearching} isPending={isPending} onPick={onPick} />
          {found.length === 0 ? (
            <p className="hint px-1">{t("picker.none")}</p>
          ) : (
            <ul className="flex flex-col" aria-label={t("picker.results")}>
              {found.map(({ recipe, isPrivate }) => (
                <li key={recipe.id} className="list-row">
                  <Button variant="ghost" fullWidth isDisabled={isPending || isPrivate} className="picker-row" onPress={() => onPick(recipe.id)}>
                    <RecipePhoto recipe={recipe} categories={recipe.categories} className="rounded-control size-10 shrink-0" />
                    <span className="min-w-0">
                      <span className="row-title block truncate">{recipe.title}</span>
                      <span className="hint block">{isPrivate ? t("picker.privateHint") : formatSetDuration(getTotalTime(recipe))}</span>
                    </span>
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </div>
  );
};
