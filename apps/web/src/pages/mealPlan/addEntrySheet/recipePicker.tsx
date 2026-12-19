import type { FC } from "react";
import { Button, SearchField } from "@heroui/react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { SectionLoading } from "../../../components/loading/sectionLoading";
import { RecipePhoto } from "../../../components/recipePhoto/recipePhoto";
import { useLibrary } from "../../../hooks/useLibrary";
import { getTotalTime } from "../../../utils/recipeUtils/recipeHelpers";
import { formatSetDuration } from "../../../utils/recipeUtils/recipeLabels";
import { searchRecipes } from "../utils/searchRecipes";

interface RecipePickerProps {
  /** A household plan: private recipes can't be picked */
  isShared: boolean;
  isPending: boolean;
  onPick: (recipeId: string) => void;
}

/** Search field and the matching recipes of the library (own, saved, household); pressing one picks it. */
export const RecipePicker: FC<RecipePickerProps> = ({ isShared, isPending, onPick }) => {
  const { t } = useTranslation("mealPlan");
  const { recipes, isLoading } = useLibrary();
  const [text, setText] = useState("");
  const found = searchRecipes(recipes, text, isShared);
  return (
    <div className="flex flex-col gap-3">
      <SearchField fullWidth autoFocus aria-label={t("picker.search")} value={text} onChange={setText}>
        <SearchField.Group>
          <SearchField.SearchIcon />
          <SearchField.Input placeholder={t("picker.search")} />
          <SearchField.ClearButton />
        </SearchField.Group>
      </SearchField>
      {isLoading ? (
        <SectionLoading />
      ) : found.length === 0 ? (
        <p className="hint px-1">{t("picker.none")}</p>
      ) : (
        <ul className="flex flex-col" aria-label={t("picker.results")}>
          {found.map(({ recipe, isPrivate }) => (
            <li key={recipe.id} className="list-row">
              <Button variant="ghost" fullWidth isDisabled={isPending || isPrivate} className="h-auto justify-start gap-3 px-1 py-2 text-start" onPress={() => onPick(recipe.id)}>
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
    </div>
  );
};
