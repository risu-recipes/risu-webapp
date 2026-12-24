import type { ShoppingRecipeGroup } from "@risu/shared/shopping";
import type { UnitSystem } from "@risu/shared/units";
import type { FC } from "react";
import { Button, Card } from "@heroui/react";
import { ChevronRight, Ellipsis } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { formatIngredientAmount } from "../../../utils/recipeUtils/ingredientAmount";
import { ShoppingRow } from "../shoppingRow/shoppingRow";
import { groupServingsText } from "../utils/amountText";

interface ShoppingGroupProps {
  group: ShoppingRecipeGroup;
  system: UnitSystem;
  onToggle: (itemId: string, checked: boolean) => void;
  /** Opens the sheet with the servings and "Remove from list" */
  onOptions: (group: ShoppingRecipeGroup) => void;
}

/** Card with the open items of one recipe: its title (a link), the servings shopped for, and the ⋯ whose sheet changes them or removes the recipe. */
export const ShoppingGroup: FC<ShoppingGroupProps> = ({ group, system, onToggle, onOptions }) => {
  const { t } = useTranslation("shopping");
  const { recipeTitle } = group;
  const title = (
    <>
      <span className="truncate">{recipeTitle}</span>
      {group.recipeId && <ChevronRight className="list-chevron ms-0" aria-hidden />}
    </>
  );

  return (
    <Card className="list-card mb-3 break-inside-avoid md:mb-4">
      <div className="flex min-h-13 items-center gap-2 pr-2 pl-4">
        {group.recipeId
          ? <Link to={`/recipe/${group.recipeId}`} className="section-title flex min-w-0 items-center gap-0.5">{title}</Link>
          : <span className="section-title flex min-w-0 items-center">{title}</span>}
        <span className="hint ms-auto max-w-[40%] shrink-0 truncate">{groupServingsText(group)}</span>
        <Button isIconOnly variant="ghost" size="sm" aria-label={t("group.options", { title: recipeTitle })} aria-haspopup="dialog" onPress={() => onOptions(group)}>
          <Ellipsis />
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
