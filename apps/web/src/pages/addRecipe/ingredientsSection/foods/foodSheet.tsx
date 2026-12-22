import type { FoodNameEntry } from "@risu/shared/foods/foodApi";
import type { FoodSuggestion } from "@risu/shared/foods/search";
import type { FC, ReactNode } from "react";
import type { Ingredient } from "../../../../models/recipe";
import type { FoodLink } from "./editorFoods";
import { Button, ListBox, SearchField, Separator } from "@heroui/react";
import { foodChoiceFor, matchedFoodOf } from "@risu/shared/foods/linkRules";
import { foodNameIn } from "@risu/shared/foods/search";
import { noFood } from "@risu/shared/recipe";
import { Check, Plus, Shapes, WandSparkles } from "lucide-react";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { FoodAvatar } from "../../../../components/foodAvatar/foodAvatar";
import { SectionLoading } from "../../../../components/loading/sectionLoading";
import { ResponsiveDialog } from "../../../../components/responsiveDialog/responsiveDialog";
import { SectionError } from "../../../../components/sectionError/sectionError";
import { formatQuantity } from "../../../../utils/units/formatQuantity";
import { linkedFoodOf, sheetOptionsFor, sheetSearch } from "./editorFoods";
import { useFoods } from "./foodsContext";

interface FoodSheetProps {
  ingredient: Ingredient;
  /** The ingredient's link right now (not waiting for the pause after typing) */
  link: FoodLink;
  /** The `food` to store: an id, "none", or undefined to match automatically */
  onChoose: (food: string | undefined) => void;
  onClose: () => void;
}

/** "2 tbsp Olive oil · cold pressed", the unit named in the app language */
function ingredientLine({ amount, unit, name, info }: Ingredient): string {
  const line = [amount ? formatQuantity(amount, unit, "original") : unit, name].filter(Boolean).join(" ");
  return info ? `${line} · ${info}` : line;
}

const OptionRow: FC<{ icon: ReactNode; title: ReactNode; hint?: ReactNode; isCurrent: boolean }> = ({ icon, title, hint, isCurrent }) => (
  <>
    <span className="food-sheet__icon">{icon}</span>
    <span className="flex min-w-0 flex-1 flex-col">
      <span className="truncate font-medium">{title}</span>
      {hint && <span className="hint truncate text-xs">{hint}</span>}
    </span>
    {isCurrent && <Check aria-hidden className="size-4 shrink-0" />}
  </>
);

const noFoodKey = "__none";
const automaticKey = "__automatic";

/**
 * Chooses the food of an ingredient: a search, the fitting foods with the current one marked, "No food", and
 * "Match automatically" last (only after a food or "No food" was chosen). Tapping an option chooses it and closes the
 * sheet. The row mounts it only while it is open, so closed sheets do no work while the recipe is typed.
 */
export const FoodSheet: FC<FoodSheetProps> = ({ ingredient, link, onChoose, onClose }) => {
  const { t } = useTranslation("editor");
  const { foods, error, retry, language, isAdmin } = useFoods();
  const [search, setSearch] = useState("");
  const current = linkedFoodOf(link);
  const { name } = ingredient;
  const suggested = useMemo(() => (foods ? sheetOptionsFor(foods, { name }, language, current) : []), [foods, name, language, current]);
  const options: FoodSuggestion<FoodNameEntry>[] = foods && search.trim() ? sheetSearch(foods, search, language) : suggested;
  const automatic = foods ? matchedFoodOf(foods, ingredient, language) : null;
  // Only offered to go back from a choice: an ingredient matched automatically already is
  const offersAutomatic = ingredient.food !== undefined;
  const newFoodName = search.trim() || name.trim();
  const line = ingredientLine(ingredient);

  const choose = (key: string) => {
    if (key === noFoodKey) onChoose(noFood);
    else if (key === automaticKey) onChoose(undefined);
    else if (foods) onChoose(foodChoiceFor(foods, ingredient, language, key));
    onClose();
  };

  return (
    <ResponsiveDialog isOpen onOpenChange={(isOpen) => !isOpen && onClose()} title={t("food.sheetTitle")}>
      <ResponsiveDialog.Body className="flex flex-col gap-3">
        {line && <p className="hint -mt-2">{line}</p>}
        <SearchField fullWidth aria-label={t("food.search")} value={search} onChange={setSearch}>
          <SearchField.Group>
            <SearchField.SearchIcon />
            <SearchField.Input placeholder={t("food.search")} />
            <SearchField.ClearButton />
          </SearchField.Group>
        </SearchField>
        {!foods && (error === undefined ? <SectionLoading /> : <SectionError variant="plain" message={t("food.loadFailed")} onRetry={retry} />)}
        {foods && options.length === 0 && newFoodName && (
          <div className="flex flex-col items-center gap-3 py-2">
            <p className="hint">{t("food.noneFound")}</p>
            {isAdmin && (
              <Button
                variant="secondary"
                onPress={() => window.open(`/admin/foods/new?name=${encodeURIComponent(newFoodName)}`, "_blank", "noopener")}
              >
                <Plus />
                {t("food.addAsNew")}
              </Button>
            )}
          </div>
        )}
        {options.length > 0 && (
          <ListBox aria-label={t("food.suggestions")} className="food-sheet__list" onAction={(key) => choose(String(key))}>
            {options.map(({ food, alsoKnownAs }) => {
              const isCurrent = food.id === current?.id;
              const foodName = foodNameIn(food, language);
              return (
                <ListBox.Item key={food.id} id={food.id} textValue={foodName} className="food-sheet__option">
                  <OptionRow
                    icon={<FoodAvatar food={food} />}
                    title={alsoKnownAs ? <>{foodName}<span className="hint font-normal">{` · ${t("food.alsoKnownAs", { name: alsoKnownAs })}`}</span></> : foodName}
                    hint={isCurrent ? (link.kind === "chosen" ? t("food.chosenByYou") : t("food.matchedAutomatically")) : undefined}
                    isCurrent={isCurrent}
                  />
                </ListBox.Item>
              );
            })}
          </ListBox>
        )}
        <Separator />
        <ListBox aria-label={t("food.sheetTitle")} className="food-sheet__list" onAction={(key) => choose(String(key))}>
          <ListBox.Item id={noFoodKey} textValue={t("food.noFood")} className="food-sheet__option">
            <OptionRow icon={<Shapes aria-hidden className="size-4" />} title={t("food.noFood")} hint={t("food.noFoodHint")} isCurrent={link.kind === "none"} />
          </ListBox.Item>
          {offersAutomatic && (
            <ListBox.Item id={automaticKey} textValue={t("food.matchAutomatically")} className="food-sheet__option">
              <OptionRow
                icon={<WandSparkles aria-hidden className="size-4" />}
                title={t("food.matchAutomatically")}
                hint={automatic ? t("food.wouldLink", { name: foodNameIn(automatic.food, language) }) : t("food.findsNothing")}
                isCurrent={false}
              />
            </ListBox.Item>
          )}
        </ListBox>
      </ResponsiveDialog.Body>
    </ResponsiveDialog>
  );
};
