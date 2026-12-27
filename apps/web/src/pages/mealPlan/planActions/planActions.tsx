import type { FC } from "react";
import { Button, ButtonGroup, buttonVariants } from "@heroui/react";
import { ListTodo, ShoppingCartPlus, WandSparkles } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";

interface PlanActionsProps {
  isDisabled: boolean;
  onFill: () => void;
  onAddToList: () => void;
}

/** The row above the days: filling the coming days, with the rules beside it, and adding to the shopping list. */
export const PlanActions: FC<PlanActionsProps> = ({ isDisabled, onFill, onAddToList }) => {
  const { t } = useTranslation("mealPlan");
  return (
    <div className="flex gap-2">
      <ButtonGroup variant="secondary" aria-label={t("fill.group")} role="group">
        <Button className="px-3" isDisabled={isDisabled} onPress={onFill}>
          <WandSparkles />
          {t("fill.short")}
        </Button>
        <Link to="/meal-plan/rules" aria-label={t("rules.link")} className={buttonVariants({ isIconOnly: true, variant: "secondary" })}>
          <ButtonGroup.Separator />
          <ListTodo />
        </Link>
      </ButtonGroup>
      <Button className="min-w-0 flex-1 px-2" variant="secondary" aria-label={t("list.title")} isDisabled={isDisabled} onPress={onAddToList}>
        <ShoppingCartPlus />
        <span className="max-[359px]:hidden">{t("list.title")}</span>
        <span className="min-[360px]:hidden">{t("list.short")}</span>
      </Button>
    </div>
  );
};
