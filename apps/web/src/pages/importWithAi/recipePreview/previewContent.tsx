import type { FC, PropsWithChildren } from "react";
import type { RecipeDraft } from "@/models/recipe";
import { Card } from "@heroui/react";
import { isServingsUnit } from "@risu/shared/recipe";
import { useTranslation } from "react-i18next";
import { Section } from "@/components/layouts/section/section";
import { StepNumber } from "@/components/recipe/stepNumber/stepNumber";
import { useUnitSystem } from "@/hooks/useUnitSystem";
import { formatNumber } from "@/utils/numberUtils";
import { formatIngredientAmount } from "@/utils/recipeUtils/ingredientAmount";
import { formatRecipeMeta } from "@/utils/recipeUtils/recipeFacts";
import { getGroupOffsets } from "@/utils/recipeUtils/stepUtils";

/** An unsaved recipe to read through; `children` go below its facts */
export const PreviewContent: FC<PropsWithChildren<{ recipe: RecipeDraft }>> = ({ recipe, children }) => {
  const { t } = useTranslation("ai");
  const unitSystem = useUnitSystem();
  const { total, level } = formatRecipeMeta(recipe);
  const { amount, unit } = recipe.amountsTo;
  const makes = isServingsUnit(unit) || !unit.trim() ? t("preview.servings", { count: amount }) : `${formatNumber(amount)} ${unit}`;
  const offsets = getGroupOffsets(recipe.stepCategories);

  return (
    <>
      <div className="flex flex-col gap-2">
        <h1 className="hero-title">{recipe.title}</h1>
        <div className="recipe-facts">
          {amount > 0 && <span>{makes}</span>}
          {total && <span>{total}</span>}
          {level && <span>{level}</span>}
        </div>
        {recipe.description && <p className="hint">{recipe.description}</p>}
      </div>
      {children}
      <Section label={t("preview.ingredients")}>
        {recipe.ingredientCategories.map((group) => (
          <Card key={group.ingredients[0]?.id ?? group.name} className="gap-0 py-1">
            {group.name && <h3 className="section-label pt-2">{group.name}</h3>}
            {group.ingredients.map((ingredient) => (
              <div key={ingredient.id} className="list-row">
                <span className="w-20 shrink-0 font-bold">{formatIngredientAmount(ingredient, 1, unitSystem)}</span>
                <span className="min-w-0 flex-1">
                  {ingredient.name}
                  {ingredient.info && <span className="hint">{` · ${ingredient.info}`}</span>}
                </span>
              </div>
            ))}
          </Card>
        ))}
      </Section>
      <Section label={t("preview.steps")}>
        {recipe.stepCategories.map((group, index) => (
          <div key={group.steps[0]?.id ?? group.name} className="flex flex-col gap-3">
            {group.name && <h3 className="section-label mt-1">{group.name}</h3>}
            {group.steps.map((step, position) => (
              <div key={step.id} className="flex gap-3">
                <StepNumber step={offsets[index]! + position + 1} />
                <p className="min-w-0 flex-1 whitespace-pre-line">{step.text}</p>
              </div>
            ))}
          </div>
        ))}
      </Section>
      {recipe.note && (
        <Section label={t("preview.note")}>
          <p className="whitespace-pre-line">{recipe.note}</p>
        </Section>
      )}
    </>
  );
};
