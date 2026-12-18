import type { ShoppingRecipeGroup } from "@risu/shared/shopping";
import type { UnitSystem } from "@risu/shared/units";
import type { FC } from "react";
import { Button, Card } from "@heroui/react";
import { ChevronRight, X } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { ServingsField } from "../../../components/servingsField/servingsField";
import { formatIngredientAmount, multiplierToServings, servingsToMultiplier } from "../../../utils/recipeUtils/ingredientAmount";
import { ShoppingRow } from "../shoppingRow/shoppingRow";

interface ShoppingGroupProps {
  group: ShoppingRecipeGroup;
  system: UnitSystem;
  onToggle: (itemId: string, checked: boolean) => void;
  onRemove: (group: ShoppingRecipeGroup) => void;
  onMultiplierChange: (groupId: string, multiplier: number) => void;
}

/** Card with the open items of one recipe and its servings control. */
export const ShoppingGroup: FC<ShoppingGroupProps> = ({ group, system, onToggle, onRemove, onMultiplierChange }) => {
  const { t } = useTranslation("shopping");
  const { amountsTo, recipeTitle } = group;
  const title = (
    <>
      <span className="truncate">{recipeTitle}</span>
      {group.recipeId && <ChevronRight className="text-muted size-4 shrink-0" aria-hidden />}
    </>
  );

  return (
    <Card className="list-card mb-3 break-inside-avoid md:mb-4">
      <div className="border-separator flex items-center gap-2 border-b py-2 pr-2 pl-4">
        {group.recipeId
          ? <Link to={`/recipe/${group.recipeId}`} className="section-title flex min-w-0 flex-1 items-center gap-0.5">{title}</Link>
          : <span className="section-title flex min-w-0 flex-1 items-center">{title}</span>}
        {amountsTo.amount > 0 && (
          <ServingsField
            label={t("group.servingsOf", { title: recipeTitle })}
            servings={multiplierToServings(group.amountMultiplier, amountsTo.amount)}
            unit={amountsTo.unit}
            onChange={(servings) => {
              const multiplier = servingsToMultiplier(servings, amountsTo.amount);
              if (multiplier !== undefined) onMultiplierChange(group.id, multiplier);
            }}
          />
        )}
        <Button isIconOnly variant="ghost" size="sm" aria-label={t("group.remove", { title: recipeTitle })} onPress={() => onRemove(group)}>
          <X />
        </Button>
      </div>
      {group.items.map((item) => (
        <ShoppingRow
          key={item.id}
          name={item.name}
          amount={formatIngredientAmount(item, group.amountMultiplier, system)}
          isChecked={item.checked}
          onToggle={(checked) => onToggle(item.id, checked)}
        />
      ))}
    </Card>
  );
};
