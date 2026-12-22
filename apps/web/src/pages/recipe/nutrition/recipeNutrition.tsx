import type { RecipeNutrition as Nutrition } from "@risu/shared/recipe";
import type { TFunction } from "i18next";
import type { FC } from "react";
import type { Recipe } from "../../../models/recipe";
import { Button, Card, Popover } from "@heroui/react";
import { Info } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useAuth } from "../../../contexts/authContext";
import { useRecipePage } from "../../../contexts/recipePageContext";
import { formatNumber } from "../../../utils/numberUtils";

const shownNutrients = ["protein", "carbs", "fat", "fibre", "salt"] as const;

/** "Nutrition per serving", or what else the values are for */
export function nutritionTitle(t: TFunction<"recipe">, per: Nutrition["per"], amountsTo: Recipe["amountsTo"]): string {
  if (per === "serving") return t("nutrition.perServing");
  if (per === "recipe") return t("nutrition.perRecipe");
  const unit = amountsTo.unit.trim();
  return amountsTo.amount === 1 ? t("nutrition.perOne", { unit }) : t("nutrition.perUnit", { amount: formatNumber(amountsTo.amount), unit });
}

/** The estimated nutrition under the ingredients; left out when the API has none or the viewer turned it off. */
export const RecipeNutrition: FC = () => {
  const { t } = useTranslation("recipe");
  const { recipe } = useRecipePage();
  const { user } = useAuth();
  const { nutrition } = recipe;
  if (!nutrition || user?.showNutrition === false) return null;
  const { values } = nutrition;

  return (
    <Card className="@container gap-3">
      <div className="flex items-center gap-2">
        <h2 className="section-label flex-1">{nutritionTitle(t, nutrition.per, recipe.amountsTo)}</h2>
        <Popover>
          <Button isIconOnly size="sm" variant="ghost" aria-label={t("nutrition.about")} className="-my-1 -me-2">
            <Info />
          </Button>
          <Popover.Content className="max-w-xs">
            <Popover.Dialog className="flex flex-col gap-2">
              <Popover.Heading className="row-title">{t("nutrition.about")}</Popover.Heading>
              <p className="hint">{t("nutrition.explanation")}</p>
              {user && <p className="hint">{t("nutrition.turnOff")}</p>}
            </Popover.Dialog>
          </Popover.Content>
        </Popover>
      </div>
      <p className="nutrition-total">{t("nutrition.kcal", { value: formatNumber(values.kcal) })}</p>
      {/* One row of five: short labels on screen ("Kohlenh."), the full word for screen readers and as a tooltip */}
      <dl className="nutrition-values">
        {shownNutrients.map((key) => {
          const name = t(`nutrition.${key}`);
          const short = t(`nutrition.short.${key}`);
          return (
            <div key={key} className="flex min-w-0 flex-col">
              <dt className="text-muted truncate text-xs" title={short === name ? undefined : name}>
                {short === name
                  ? name
                  : (
                      <>
                        <span aria-hidden>{short}</span>
                        <span className="sr-only">{name}</span>
                      </>
                    )}
              </dt>
              <dd className="text-sm font-bold whitespace-nowrap">{t("nutrition.grams", { value: formatNumber(values[key]) })}</dd>
            </div>
          );
        })}
      </dl>
      <p className="hint">{t("nutrition.basedOn", { counted: nutrition.counted, total: nutrition.total })}</p>
    </Card>
  );
};
