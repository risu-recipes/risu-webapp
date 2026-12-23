import type { RecipeNutrition as Nutrition } from "@risu/shared/recipe";
import type { TFunction } from "i18next";
import type { FC } from "react";
import type { Recipe } from "../../../models/recipe";
import { Button, Card, Disclosure } from "@heroui/react";
import { referenceDay } from "@risu/shared/nutrition/dailyNeeds";
import { ChevronDown, ChevronUp, Info } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router";
import { NutritionSheet } from "../../../components/nutritionSheet/nutritionSheet";
import { useAuth } from "../../../contexts/authContext";
import { useRecipePage } from "../../../contexts/recipePageContext";
import { useNutritionProfile } from "../../../hooks/useNutritionProfile";
import { formatNumber } from "../../../utils/numberUtils";
import { leftOutIngredients, nutritionComparison } from "../../../utils/nutrition/cardModel";
import { NutritionCompact } from "./nutritionCompact";
import { NutritionDetails, nutritionSettingsPath } from "./nutritionDetails";

/** "Nutrition per serving", or what else the values are for */
export function nutritionTitle(t: TFunction<"recipe">, per: Nutrition["per"], amountsTo: Recipe["amountsTo"]): string {
  if (per === "serving") return t("nutrition.perServing");
  if (per === "recipe") return t("nutrition.perRecipe");
  const unit = amountsTo.unit.trim();
  return amountsTo.amount === 1 ? t("nutrition.perOne", { unit }) : t("nutrition.perUnit", { amount: formatNumber(amountsTo.amount), unit });
}

/**
 * The estimated nutrition under the ingredients, compact until opened (never remembered as open); left out when the
 * API has none or the viewer turned it off. With daily needs it compares with the person's own day.
 */
export const RecipeNutrition: FC = () => {
  const { t } = useTranslation("recipe");
  const navigate = useNavigate();
  const { recipe } = useRecipePage();
  const { user } = useAuth();
  const { profile, needs, isLoading } = useNutritionProfile();
  const [isOpen, setIsOpen] = useState(false);
  const [isSheetOpen, setIsSheetOpen] = useState(false);
  const { nutrition } = recipe;
  if (!nutrition || user?.showNutrition === false) return null;

  // Until a signed-in person's needs are known the card compares with nothing, so it does not jump from one day to the other
  const isWaiting = user !== null && isLoading;
  const comparison = isWaiting ? null : nutritionComparison(nutrition, recipe, needs);
  const title = nutritionTitle(t, nutrition.per, recipe.amountsTo);
  const dayKcal = needs?.kcal ?? referenceDay.kcal;

  return (
    <Card className="nutrition-card @container gap-3">
      <Disclosure isExpanded={isOpen} onExpandedChange={setIsOpen} className="flex flex-col gap-2.5">
        <div className="flex items-center gap-2">
          <Disclosure.Heading level={2} className="min-w-0 flex-1">
            <Disclosure.Trigger className="nutrition-toggle">
              <span className="section-label min-w-0 flex-1 truncate">{title}</span>
              <span className="nutrition-toggle__label" aria-hidden>
                {isOpen ? t("nutrition.less") : t("nutrition.details")}
                {isOpen ? <ChevronUp className="size-4" /> : <ChevronDown className="size-4" />}
              </span>
            </Disclosure.Trigger>
          </Disclosure.Heading>
          <Button isIconOnly size="sm" variant="ghost" aria-label={t("nutrition.about")} className="-my-1 -me-2" onPress={() => setIsSheetOpen(true)}>
            <Info />
          </Button>
        </div>
        {!isOpen && <NutritionCompact kcal={nutrition.values.kcal} comparison={comparison} dayKcal={dayKcal} />}
        <Disclosure.Content>
          <Disclosure.Body className="p-0">
            {/* Only while open, so the closed card does not hold every value twice */}
            {isOpen && (
              <NutritionDetails
                nutrition={nutrition}
                comparison={comparison}
                dayKcal={dayKcal}
                offerSetUp={user !== null && !isWaiting && !profile && comparison !== null}
                offerEdit={profile !== null}
              />
            )}
          </Disclosure.Body>
        </Disclosure.Content>
      </Disclosure>
      <NutritionSheet
        isOpen={isSheetOpen}
        onOpenChange={setIsSheetOpen}
        recipe={{ nutrition, leftOut: leftOutIngredients(recipe, nutrition) }}
        profile={profile}
        needs={needs}
        imperial={user?.units === "imperial"}
        isSignedIn={user !== null}
        onEdit={user ? () => navigate(nutritionSettingsPath) : undefined}
      />
    </Card>
  );
};
