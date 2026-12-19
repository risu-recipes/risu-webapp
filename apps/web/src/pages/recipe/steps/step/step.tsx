import type { FC } from "react";
import type { Step as StepType } from "../../../../models/recipe";
import { Button, Chip } from "@heroui/react";
import { stepPictureUrl } from "@risu/shared/image";
import { Check, Undo2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useRecipePage } from "../../../../contexts/recipePageContext";
import { useUnitSystem } from "../../../../hooks/useUnitSystem";
import { formatIngredientAmount } from "../../../../utils/recipeUtils/ingredientAmount";
import { getStepCount } from "../../../../utils/recipeUtils/recipeHelpers";
import {
  getStepIngredients,
  getStepState,
} from "../../../../utils/recipeUtils/stepUtils";

interface StepProps {
  step: StepType;
  /** Flat index of the step across all groups. */
  index: number;
}

export const Step: FC<StepProps> = ({ step, index }) => {
  const { t } = useTranslation(["recipe", "common"]);
  const { recipe, progress, stepPictureUrls } = useRecipePage();
  const { amountMultiplier } = progress;
  const unitSystem = useUnitSystem();
  const pictureUrl = stepPictureUrls?.[step.id] ?? stepPictureUrl(recipe, step.id);
  const isDone = progress.done.includes(index);
  const isCurrent = progress.current === index;

  return (
    <div className="flex gap-3 pb-3">
      <Button
        isIconOnly
        size="sm"
        variant="ghost"
        className="step-dot"
        data-state={getStepState(index, progress)}
        aria-label={t("steps.goTo", { number: index + 1 })}
        onPress={() => progress.goTo(index)}
      >
        {isDone ? <Check /> : index + 1}
      </Button>
      <div className="flex min-w-0 flex-1 flex-col gap-2.5 pt-1">
        <p
          className={
            isCurrent ? "font-semibold" : isDone ? "text-muted" : undefined
          }
        >
          {step.text}
        </p>
        {pictureUrl && (
          <img src={pictureUrl} alt="" loading="lazy" decoding="async" className="photo w-full rounded-card" />
        )}
        {isCurrent && (
          <>
            <div className="flex flex-wrap gap-1.5">
              {getStepIngredients(step, recipe).map((ingredient) => (
                <Chip key={ingredient.id} size="sm" variant="secondary">
                  <b>{formatIngredientAmount(ingredient, amountMultiplier, unitSystem)}</b>{" "}
                  {ingredient.name}
                </Chip>
              ))}
            </div>
            <div className="flex gap-2">
              <Button
                size="sm"
                variant="outline"
                isDisabled={index === 0}
                onPress={() => progress.back(index)}
              >
                {t("common:actions.back")}
              </Button>
              {isDone ? (
                <Button
                  size="sm"
                  variant="secondary"
                  onPress={() => progress.undo(index)}
                >
                  <Undo2 />
                  {t("steps.undo")}
                </Button>
              ) : (
                <Button
                  size="sm"
                  variant="primary"
                  onPress={() => progress.complete(index, getStepCount(recipe))}
                >
                  {t("steps.done")}
                </Button>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
};
