import type { FC } from "react";
import type { IngredientName } from "../utils/editorInput";
import type { IngredientCategory } from "@/models/recipe";
import { Button } from "@heroui/react";
import { createContext, use, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { ingredientLabel, ingredientNamesOf, sameIngredientNames } from "../utils/editorInput";

/** Only the links read them, so step rows skip rendering while ingredients are typed */
export const StepIngredientsContext = createContext<IngredientName[]>([]);

/** Same list until an id or name changes */
export function useIngredientNames(groups: IngredientCategory[]): IngredientName[] {
  const names = useMemo(() => ingredientNamesOf(groups), [groups]);
  const [kept, setKept] = useState(names);
  const isSame = sameIngredientNames(kept, names);
  if (!isSame) setKept(names);
  return isSame ? kept : names;
}

interface StepIngredientLinksProps {
  refs: string[];
  onOpen: () => void;
}

/** Deleted ingredients are left out, as on saving */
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
