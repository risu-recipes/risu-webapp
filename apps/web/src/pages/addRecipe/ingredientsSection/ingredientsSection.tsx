import type { RecipePatch } from "../recipeEditor/useRecipeEditor";
import type { ListChange } from "../utils/useListEditing";
import type { RecipeProblem } from "../utils/validateRecipe";
import type { IngredientCategory, RecipeDraft } from "@/models/recipe";
import { Card } from "@heroui/react";
import { memo, useCallback, useMemo, useRef } from "react";
import { useTranslation } from "react-i18next";
import { AddGroupButton } from "../editorGroup/editorGroup";
import { EditorSection } from "../editorSection/editorSection";
import { isBlankIngredient } from "../utils/editorRecipe";
import { atLeastOne, groupKey, useGroups } from "../utils/useGroups";
import { FoodsProvider } from "./foods/foodsContext";
import { IngredientGroup } from "./ingredientGroup";
import { IngredientSheet } from "./ingredientSheet";
import { MakesFields } from "./makesFields";
import { useIngredientLine } from "./useIngredientLine";
import { useIngredientSheet } from "./useIngredientSheet";

interface IngredientsSectionProps {
  ingredientCategories: IngredientCategory[];
  amountsTo: RecipeDraft["amountsTo"];
  language: string;
  /** What a refused save found, by ingredient id */
  problems: Map<string, RecipeProblem>;
  onChange: (patch: RecipePatch) => void;
  /** Drops the line that was left blank */
  onDropBlank: () => void;
  /** What the open sheet would change; null once it is saved or cancelled */
  onPending: (patch: RecipePatch | null) => void;
}

const newGroup = (): IngredientCategory => ({ name: "", ingredients: [] });
const noGroups = [newGroup()];
const hasNoRows = ({ ingredients }: IngredientCategory) => ingredients.every(isBlankIngredient);

/**
 * The ingredients by group. The last row of a group may be a line to type in (`useIngredientLine`), every other row
 * opens the sheet (`useIngredientSheet`), and both change the groups through `setGroups`. Its handlers work on the
 * groups as they are when the change applies, so they stay the same and an unchanged group (and its rows) skips rendering.
 */
export const IngredientsSection = memo(({ ingredientCategories, amountsTo, language, problems, onChange, onDropBlank, onPending }: IngredientsSectionProps) => {
  const { t } = useTranslation("editor");
  const groups = atLeastOne(ingredientCategories, noGroups);
  const setGroups: ListChange<IngredientCategory> = useCallback((change) => onChange((recipe) => ({ ingredientCategories: change(atLeastOne(recipe.ingredientCategories, noGroups)) })), [onChange]);
  const { editing, naming, adding } = useGroups(groups, setGroups, newGroup, hasNoRows);
  const { lineId, startLine, leaveLine } = useIngredientLine(groups, setGroups, onDropBlank);
  const sheet = useIngredientSheet(groups, setGroups, onPending);
  const { open: openSheet, opened } = sheet;
  const handlers = useMemo(() => ({ startLine, leaveLine, openSheet }), [startLine, leaveLine, openSheet]);
  const cardRef = useRef<HTMLDivElement>(null);

  const focusAfterSheet = () => {
    const selector = sheet.takeFocusAfter();
    if (selector) cardRef.current?.querySelector<HTMLElement>(selector)?.focus();
  };

  return (
    <FoodsProvider language={language}>
      <EditorSection title={t("ingredients.title")}>
        <Card ref={cardRef} className="gap-2">
          <MakesFields amountsTo={amountsTo} onChange={onChange} />
          {groups.map((group, index) => (
            <IngredientGroup
              key={groupKey(index)}
              group={group}
              index={index}
              count={groups.length}
              isNaming={naming === index}
              lineId={group.ingredients.at(-1)?.id === lineId ? lineId : null}
              problems={problems}
              editing={editing}
              handlers={handlers}
              end={index === groups.length - 1 ? <AddGroupButton adding={adding} /> : undefined}
            />
          ))}
        </Card>
      </EditorSection>
      {opened && (
        <IngredientSheet
          key={opened.key}
          isOpen={sheet.isOpen}
          initial={opened.ingredient}
          onDraft={sheet.draft}
          onSave={sheet.save}
          onDelete={sheet.remove}
          onClose={sheet.close}
          onClosed={focusAfterSheet}
        />
      )}
    </FoodsProvider>
  );
});
