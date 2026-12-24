import type { DailyNeeds } from "@risu/shared/nutrition/dailyNeeds";
import type { NutritionProfileInput } from "@risu/shared/nutrition/profile";
import type { RecipeNutrition } from "@risu/shared/recipe";
import type { FC, PropsWithChildren } from "react";
import type { NutritionComparison } from "../../utils/nutrition/cardModel";
import { Button } from "@heroui/react";
import { mainMealShare } from "@risu/shared/nutrition/meals";
import { Info } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useInstance } from "../../hooks/useInstance";
import { intlLocale } from "../../i18n/i18n";
import { formatPercent } from "../../utils/numberUtils";
import { ResponsiveDialog } from "../responsiveDialog/responsiveDialog";
import { DaySection } from "./daySection";
import { MealSharesTable } from "./mealSharesTable";
import { SuggestedMeal } from "./suggestedMeal";

const Section: FC<PropsWithChildren<{ title: string }>> = ({ title, children }) => (
  <section className="flex flex-col gap-2">
    <h3 className="section-label">{title}</h3>
    {children}
  </section>
);

interface NutritionSheetProps {
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
  /** How the recipe on the page was added up; left out where there is no recipe (the settings) */
  recipe?: { nutrition: RecipeNutrition; leftOut: string[]; comparison: NutritionComparison | null };
  profile: NutritionProfileInput | null;
  needs: DailyNeeds | null;
  imperial: boolean;
  /** Signed in: mentions that nutrition can be turned off */
  isSignedIn: boolean;
  /** Opens the daily needs; left out on the page that is that place, and for visitors */
  onEdit?: () => void;
}

/** "How these numbers work": the recipe's estimate, the person's day, servings, the high and low rules and the disclaimer */
export const NutritionSheet: FC<NutritionSheetProps> = ({ isOpen, onOpenChange, recipe, profile, needs, imperial, isSignedIn, onEdit }) => {
  const { t } = useTranslation("recipe");
  const { instance } = useInstance();
  // The category list is open to signed-in people, and to visitors while the server shows public content
  const canListCategories = isSignedIn || instance?.publicContent === true;
  const close = () => onOpenChange(false);
  const edit = onEdit && (() => {
    close();
    onEdit();
  });
  const leftOut = recipe?.leftOut ?? [];

  return (
    <ResponsiveDialog isOpen={isOpen} onOpenChange={onOpenChange} title={t("nutrition.about")}>
      <ResponsiveDialog.Body className="flex flex-col gap-5">
        {recipe && (
          <Section title={t("nutrition.sheet.recipe")}>
            <p className="text-sm">
              {t(`nutrition.sheet.${recipe.nutrition.per === "serving" ? "howServing" : recipe.nutrition.per === "unit" ? "howUnit" : "howRecipe"}`)}
              {" "}
              {leftOut.length > 0
                ? t(leftOut.length === 1 ? "nutrition.sheet.countedLeftOutOne" : "nutrition.sheet.countedLeftOut", { counted: recipe.nutrition.counted, total: recipe.nutrition.total, names: new Intl.ListFormat(intlLocale(), { type: "conjunction" }).format(leftOut) })
                : t("nutrition.sheet.counted", { counted: recipe.nutrition.counted, total: recipe.nutrition.total })}
              {" "}
              {t("nutrition.sheet.smallLeftOut")}
            </p>
            <p className="hint">{t("nutrition.sheet.accuracy")}</p>
          </Section>
        )}
        <Section title={t("nutrition.sheet.day")}>
          <DaySection profile={profile} needs={needs} imperial={imperial} onSetUp={edit} />
        </Section>
        <Section title={t("nutrition.sheet.servings")}>
          {recipe?.comparison && <SuggestedMeal comparison={recipe.comparison} />}
          {canListCategories && <MealSharesTable />}
          <p className="text-sm">
            {t("nutrition.sheet.servingsText")}
            {!canListCategories && ` ${t("nutrition.sheet.servingsMainText", { percent: formatPercent(mainMealShare) })}`}
          </p>
        </Section>
        <Section title={t("nutrition.sheet.highLow")}>
          <p className="text-sm">{t("nutrition.sheet.bars")}</p>
          <p className="hint">{t("nutrition.sheet.rules")}</p>
        </Section>
        <div className="nutrition-disclaimer">
          <Info className="text-accent-ink mt-0.5 size-4.5 shrink-0" aria-hidden />
          <div className="flex flex-col gap-1.5">
            <p className="text-sm font-semibold">{t("nutrition.sheet.disclaimerTitle")}</p>
            <p className="hint">
              {t("nutrition.sheet.disclaimer")}
              {isSignedIn && ` ${t("nutrition.sheet.turnOff")}`}
            </p>
          </div>
        </div>
      </ResponsiveDialog.Body>
      <ResponsiveDialog.Footer>
        {/* Without daily needs the day section offers to add them instead */}
        {edit && profile && (
          <Button variant="secondary" onPress={edit}>
            {t("nutrition.editNeeds")}
          </Button>
        )}
        <Button variant="primary" onPress={close}>
          {t("nutrition.sheet.done")}
        </Button>
      </ResponsiveDialog.Footer>
    </ResponsiveDialog>
  );
};
