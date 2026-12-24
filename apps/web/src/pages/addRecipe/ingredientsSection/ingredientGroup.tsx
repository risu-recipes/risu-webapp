import type { ReactNode } from "react";
import type { Ingredient, IngredientCategory } from "../../../models/recipe";
import type { GroupEditing } from "../utils/useGroups";
import type { ListChange } from "../utils/useListEditing";
import type { RecipeProblem } from "../utils/validateRecipe";
import { memo, useCallback, useMemo, useRef } from "react";
import { useTranslation } from "react-i18next";
import { SortableList } from "../../../components/sortableList/sortableList";
import { EditorGroup } from "../editorGroup/editorGroup";
import { isBlankIngredient } from "../utils/editorRecipe";
import { newIngredient } from "../utils/newIngredient";
import { useFocusAfter } from "../utils/useFocusAfter";
import { useListEditing } from "../utils/useListEditing";
import { IngredientLine } from "./ingredientLine";
import { IngredientRow } from "./ingredientRow";

/** What the rows of every group call */
export interface IngredientHandlers {
  /** Opens a new line at the end of a group */
  startLine: (groupIndex: number) => void;
  leaveLine: (id: string) => void;
  openSheet: (id: string) => void;
}

interface IngredientGroupProps {
  group: IngredientCategory;
  index: number;
  count: number;
  isNaming: boolean;
  /** The ingredient whose line is open; always the last of its group */
  lineId: string | null;
  problems: Map<string, RecipeProblem>;
  /** The same for every group */
  editing: GroupEditing<IngredientCategory>;
  handlers: IngredientHandlers;
  end?: ReactNode;
}

export const IngredientGroup = memo(({ group, index, count, isNaming, lineId, problems, editing: { update, move, remove, setNaming }, handlers, end }: IngredientGroupProps) => {
  const { t } = useTranslation("editor");
  const { ingredients } = group;
  const { startLine, leaveLine, openSheet } = handlers;
  const setIngredients: ListChange<Ingredient> = useCallback((change) =>
    update(index, (current) => ({ ...current, ingredients: change(current.ingredients) })), [update, index]);
  const { change, reorder } = useListEditing(setIngredients, newIngredient);
  const lineRef = useRef<HTMLDivElement>(null);
  const last = ingredients.at(-1);
  const line = last && last.id === lineId ? last : null;
  const rows = useMemo(() => (line ? ingredients.slice(0, -1) : ingredients), [line, ingredients]);

  const focusLine = useFocusAfter(() => {
    const amount = lineRef.current?.querySelector("input");
    amount?.focus();
    amount?.select();
  });
  const nextLine = () => {
    if (!line || !isBlankIngredient(line)) startLine(index);
    focusLine();
  };

  return (
    <EditorGroup
      name={group.name}
      onNameChange={(name) => update(index, (current) => ({ ...current, name }))}
      index={index}
      count={count}
      onMove={(up) => move(index, up)}
      onRemove={() => remove(index)}
      isNaming={isNaming}
      onNamingChange={(isOn) => setNaming(isOn ? index : null)}
      isEmpty={ingredients.every(isBlankIngredient)}
      addLabel={t("ingredients.add")}
      onAdd={nextLine}
      end={end}
    >
      <SortableList
        items={rows}
        getId={(ingredient) => ingredient.id}
        getName={(ingredient, i) => ingredient.name || t("ingredients.rowUnnamed", { number: i + 1 })}
        onReorder={reorder}
        className="ingredient-rows"
        renderItem={(ingredient, _i, handle) => (
          <IngredientRow ingredient={ingredient} handle={handle} problem={problems.get(ingredient.id)} onOpen={openSheet} />
        )}
      />
      {line && (
        <IngredientLine
          ref={lineRef}
          ingredient={line}
          onChange={(ingredient) => change(ingredients.length - 1, ingredient)}
          onNext={nextLine}
          onLeave={() => leaveLine(line.id)}
        />
      )}
    </EditorGroup>
  );
});
