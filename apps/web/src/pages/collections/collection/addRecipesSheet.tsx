import type { FC } from "react";
import type { RecipeOverview } from "@/models/recipe";
import { Button, Checkbox } from "@heroui/react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { ResponsiveDialog } from "@/components/dialogs/responsiveDialog/responsiveDialog";
import { SearchBox } from "@/components/fields/searchBox/searchBox";
import { PhotoRowsLoading } from "@/components/loading/photoRowsLoading";
import { RecipePhoto } from "@/components/recipe/recipePhoto/recipePhoto";
import { SectionError } from "@/components/states/sectionError/sectionError";
import { useLibrary } from "@/hooks/useLibrary";
import { formatSetDuration } from "@/utils/recipeUtils/recipeFacts";
import { getTotalTime } from "@/utils/recipeUtils/recipeHelpers";
import { searchRecipes } from "@/utils/recipeUtils/searchRecipes";

interface AddRecipesSheetProps {
  /** Recipe ids the collection holds already: ticked and not changeable here */
  presentIds: string[];
  isPending: boolean;
  /** Gets the recipes in the order they were ticked; the sheet closes itself when it resolves with true */
  onAdd: (recipes: RecipeOverview[]) => Promise<boolean>;
  onClose: () => void;
}

/** Sheet of the owner's collection: tick any number of recipes of the library (own, saved, household) and add them at once. */
export const AddRecipesSheet: FC<AddRecipesSheetProps> = ({ presentIds, isPending, onAdd, onClose }) => {
  const { t } = useTranslation("community");
  const { recipes, isLoading, isError, retry } = useLibrary();
  const [text, setText] = useState("");
  const [picked, setPicked] = useState<string[]>([]);
  const pickedRecipes = picked.flatMap((id) => recipes.find((recipe) => recipe.id === id) ?? []);
  const found = searchRecipes(recipes, text);
  const toggle = (id: string) => setPicked((ids) => (ids.includes(id) ? ids.filter((entry) => entry !== id) : [...ids, id]));

  return (
    <ResponsiveDialog isOpen onOpenChange={(isOpen) => !isOpen && onClose()} title={t("addRecipes.title")}>
      <ResponsiveDialog.Body className="flex flex-col gap-3">
        <SearchBox label={t("addRecipes.search")} value={text} onChange={setText} />
        {isLoading && <PhotoRowsLoading count={4} bordered lead="checkbox" />}
        {isError && <SectionError variant="plain" onRetry={retry} />}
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
        <Button variant="primary" isPending={isPending} isDisabled={pickedRecipes.length === 0} onPress={() => void onAdd(pickedRecipes).then((done) => done && onClose())}>
          {t("addRecipes.add", { count: pickedRecipes.length })}
        </Button>
      </ResponsiveDialog.Footer>
    </ResponsiveDialog>
  );
};
