import type { FC } from "react";
import { Button, Checkbox, SearchField } from "@heroui/react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { PhotoRowsLoading } from "../../../components/loading/photoRowsLoading";
import { RecipePhoto } from "../../../components/recipePhoto/recipePhoto";
import { ResponsiveDialog } from "../../../components/responsiveDialog/responsiveDialog";
import { useLibrary } from "../../../hooks/useLibrary";
import { getTotalTime } from "../../../utils/recipeUtils/recipeHelpers";
import { formatSetDuration } from "../../../utils/recipeUtils/recipeLabels";
import { searchRecipes } from "../../mealPlan/utils/searchRecipes";

interface AddRecipesSheetProps {
  /** Recipe ids the collection holds already: ticked and not changeable here */
  presentIds: string[];
  isPending: boolean;
  /** Gets the ids that were ticked; the sheet closes itself when it resolves with true */
  onAdd: (recipeIds: string[]) => Promise<boolean>;
  onClose: () => void;
}

/** Sheet of the owner's collection: tick any number of recipes of the library (own, saved, household) and add them at once. */
export const AddRecipesSheet: FC<AddRecipesSheetProps> = ({ presentIds, isPending, onAdd, onClose }) => {
  const { t } = useTranslation("community");
  const { recipes, isLoading, isError, retry } = useLibrary();
  const [text, setText] = useState("");
  const [picked, setPicked] = useState<string[]>([]);
  const found = searchRecipes(recipes, text);
  const toggle = (id: string) => setPicked((ids) => (ids.includes(id) ? ids.filter((entry) => entry !== id) : [...ids, id]));

  return (
    <ResponsiveDialog isOpen onOpenChange={(isOpen) => !isOpen && onClose()} title={t("addRecipes.title")}>
      <ResponsiveDialog.Body className="flex flex-col gap-3">
        <SearchField fullWidth aria-label={t("addRecipes.search")} value={text} onChange={setText}>
          <SearchField.Group>
            <SearchField.SearchIcon />
            <SearchField.Input placeholder={t("addRecipes.search")} />
            <SearchField.ClearButton />
          </SearchField.Group>
        </SearchField>
        {isLoading && <PhotoRowsLoading count={4} bordered lead="checkbox" />}
        {isError && <Button variant="secondary" onPress={retry}>{t("addToCollection.failed")}</Button>}
        {!isLoading && !isError && found.length === 0 && <p className="hint px-1">{t("addRecipes.none")}</p>}
        {!isLoading && !isError && found.length > 0 && (
          <ul className="border-border bg-surface rounded-card divide-border divide-y border" aria-label={t("addRecipes.results")}>
            {found.map(({ recipe }) => {
              const isPresent = presentIds.includes(recipe.id);
              return (
                <li key={recipe.id}>
                  <Checkbox className="checkbox--option" isSelected={isPresent || picked.includes(recipe.id)} isDisabled={isPresent || isPending} onChange={() => toggle(recipe.id)}>
                    <Checkbox.Content>
                      <Checkbox.Control>
                        <Checkbox.Indicator />
                      </Checkbox.Control>
                      <RecipePhoto recipe={recipe} categories={recipe.categories} className="rounded-control size-10 shrink-0" />
                      <span className="flex min-w-0 flex-1 flex-col">
                        <span className="row-title truncate">{recipe.title}</span>
                        <span className="hint">{isPresent ? t("addRecipes.present") : formatSetDuration(getTotalTime(recipe))}</span>
                      </span>
                    </Checkbox.Content>
                  </Checkbox>
                </li>
              );
            })}
          </ul>
        )}
      </ResponsiveDialog.Body>
      <ResponsiveDialog.Footer>
        <ResponsiveDialog.Cancel onPress={onClose} />
        <Button variant="primary" isPending={isPending} isDisabled={picked.length === 0} onPress={() => void onAdd(picked).then((done) => done && onClose())}>
          {t("addRecipes.add", { count: picked.length })}
        </Button>
      </ResponsiveDialog.Footer>
    </ResponsiveDialog>
  );
};
