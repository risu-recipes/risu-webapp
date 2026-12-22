import type { FC } from "react";
import type { IngredientCategory } from "../../../models/recipe";
import type { IngredientName } from "../utils/editorInput";
import { Button, Chip, CloseButton, Dropdown } from "@heroui/react";
import { Link2 } from "lucide-react";
import { createContext, use, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { getLinkableIngredients, ingredientLabel, ingredientNamesOf, sameIngredientNames } from "../utils/editorInput";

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
  onChange: (refs: string[]) => void;
}

/** The step's linked ingredients as chips, and the menu that links one more. */
export const StepIngredientLinks: FC<StepIngredientLinksProps> = ({ refs, onChange }) => {
  const { t } = useTranslation("editor");
  const ingredients = use(StepIngredientsContext);
  const linkable = getLinkableIngredients(ingredients, refs);
  return (
    <>
      {refs.map((ref) => (
        <Chip key={ref}>
          <Chip.Label>
            {ingredientLabel(ingredients, ref)}
          </Chip.Label>
          <CloseButton
            aria-label={t("steps.unlinkIngredient")}
            onPress={() => onChange(refs.filter((r) => r !== ref))}
          />
        </Chip>
      ))}
      <Dropdown>
        <Button variant="ghost" size="sm" isDisabled={linkable.length === 0}>
          <Link2 />
          {t("steps.linkIngredient")}
        </Button>
        <Dropdown.Popover>
          <Dropdown.Menu
            aria-label={t("steps.linkIngredient")}
            onAction={(key) => onChange([...refs, String(key)])}
          >
            {linkable.map((i) => (
              <Dropdown.Item key={i.id} id={i.id} textValue={i.name}>
                {i.name}
              </Dropdown.Item>
            ))}
          </Dropdown.Menu>
        </Dropdown.Popover>
      </Dropdown>
    </>
  );
};
