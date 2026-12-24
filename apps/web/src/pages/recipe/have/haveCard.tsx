import type { FC } from "react";
import type { HaveState } from "./haveContext";
import { Button, Card } from "@heroui/react";
import { Refrigerator, ShoppingCartPlus } from "lucide-react";
import { useTranslation } from "react-i18next";
import { SectionError } from "@/components/states/sectionError/sectionError";
import { useRecipePage } from "@/contexts/recipePageContext";
import { andList } from "@/utils/lists";
import { useAddToList } from "../useAddToList";

/**
 * "You have 7 of 9. Filo pastry and dill are missing." and a button that puts what is missing on the shopping list.
 * Foods are counted once each, as the search counts them.
 */
export const HaveCard: FC<{ state: HaveState }> = ({ state }) => {
  const { t } = useTranslation("recipe");
  const { recipe, progress } = useRecipePage();
  const { add, isAdding } = useAddToList(recipe.id);
  if (!("check" in state)) return <SectionError message={t("have.failed")} onRetry={state.retry} />;
  const { foods } = state.check;
  const missing = foods.filter((food) => food.status === "missing");
  if (foods.length === 0) return null;

  const missingIds = missing.flatMap((food) => food.ingredients.map((ingredient) => ingredient.id));

  return (
    <Card className="have-card">
      <div className="flex items-start gap-3">
        <span className="have-card__tile" aria-hidden>
          <Refrigerator />
        </span>
        <p className="min-w-0 flex-1">
          <span className="have-card__summary">{t("have.summary", { have: foods.length - missing.length, total: foods.length })}</span>
          {missing.length > 0 && ` ${t("have.missing", { count: missing.length, names: andList(missing.map((food) => food.ingredients[0].name)) })}`}
        </p>
      </div>
      {missing.length > 0 && (
        <Button variant="primary" isPending={isAdding} onPress={() => void add(progress.amountMultiplier, missingIds)}>
          <ShoppingCartPlus />
          {t("have.addMissing", { count: missing.length })}
        </Button>
      )}
    </Card>
  );
};
