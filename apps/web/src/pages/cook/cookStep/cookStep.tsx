import type { EffectiveTimer } from "@risu/shared/stepTimer";
import type { UnitSystem } from "@risu/shared/units";
import type { FC, ReactNode } from "react";
import type { Ingredient } from "../../../models/recipe";
import { Surface } from "@heroui/react";
import { useTranslation } from "react-i18next";
import { formatIngredientAmount } from "../../../utils/recipeUtils/ingredientAmount";
import { StepText } from "./stepText";

interface CookStepProps {
  group: string;
  text: string;
  /** The step's timers: the times found in the text are underlined */
  offers: EffectiveTimer[];
  /** The offers and timers, under the title */
  timers?: ReactNode;
  /** The step's own picture, if it has one. */
  pictureUrl: string | null;
  ingredients: Ingredient[];
  amountMultiplier: number;
  unitSystem: UnitSystem;
}

/** One step: its group, text, timers, picture and the ingredients it needs. */
export const CookStep: FC<CookStepProps> = ({
  group,
  text,
  offers,
  timers,
  pictureUrl,
  ingredients,
  amountMultiplier,
  unitSystem,
}) => {
  const { t } = useTranslation("recipe");

  return (
    <div className="flex min-h-full flex-col gap-3.5 pt-10 pb-6 md:gap-5 md:pt-16">
      <p className="section-label text-accent-ink">{group}</p>
      <h1 className="hero-title md:text-5xl"><StepText text={text} timers={offers} /></h1>
      {timers}
      {pictureUrl && (
        <img src={pictureUrl} alt="" decoding="async" className="cook-step-picture" />
      )}
      {ingredients.length > 0 && (
        <Surface variant="default" className="mt-4 rounded-card px-4 py-1.5">
          <p className="section-label mt-2.5 mb-1">{t("cook.youNeed")}</p>
          {ingredients.map((ingredient) => (
            <div
              key={ingredient.id}
              className="list-row justify-between text-lg"
            >
              <span>{ingredient.name}</span>
              <span className="font-bold">
                {formatIngredientAmount(ingredient, amountMultiplier, unitSystem)}
              </span>
            </div>
          ))}
        </Surface>
      )}
    </div>
  );
};
