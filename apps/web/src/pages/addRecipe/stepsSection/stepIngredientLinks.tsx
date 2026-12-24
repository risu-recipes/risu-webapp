import type { FC } from "react";
import type { IngredientCategory } from "../../../models/recipe";
import type { IngredientName } from "../utils/editorInput";
import { Button } from "@heroui/react";
import { createContext, use, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { ingredientLabel, ingredientNamesOf, sameIngredientNames } from "../utils/editorInput";

/**
 * The recipe's ingredients for the links of the steps. Only the links read them, so a step row does not render again
 * while an ingredient is typed in.
 */
export const StepIngredientsContext = createContext<IngredientName[]>([]);

/** The ingredients as steps link them; the same list until an id or a name changes (not for an amount or a unit) */
export function useIngredientNames(groups: IngredientCategory[]): IngredientName[] {
  const names = useMemo(() => ingredientNamesOf(groups), [groups]);
  const [kept, setKept] = useState(names);
  const isSame = sameIngredientNames(kept, names);
  if (!isSame) setKept(names);
  return isSame ? kept : names;
}

interface StepIngredientLinksProps {
  refs: string[];
  /** Opens the sheet that links and unlinks ingredients */
  onOpen: () => void;
}

/** The step's linked ingredients as chips; one that was deleted from the recipe is left out, as on saving. */
export const StepIngredientLinks: FC<StepIngredientLinksProps> = ({ refs, onOpen }) => {
  const { t } = useTranslation("editor");
  const ingredients = use(StepIngredientsContext);
  return refs.filter((ref) => ingredients.some(({ id }) => id === ref)).map((ref) => {
    const name = ingredientLabel(ingredients, ref);
    return (
      <Button key={ref} size="sm" className="step-chip" aria-label={t("steps.linkedIngredient", { name })} onPress={onOpen}>
        <span className="truncate">{name}</span>
      </Button>
    );
  });
};
