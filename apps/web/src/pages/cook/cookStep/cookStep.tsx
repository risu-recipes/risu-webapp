import type { UnitSystem } from "@risu/shared/units";
import type { FC } from "react";
import type { Ingredient } from "../../../models/recipe";
import { Surface } from "@heroui/react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useTranslation } from "react-i18next";
import { formatIngredientAmount } from "../../../utils/recipeUtils/ingredientAmount";
import { getSwipeAction } from "../swipe";

interface CookStepProps {
  index: number;
  group: string;
  text: string;
  /** The step's own picture, if it has one. */
  pictureUrl: string | null;
  ingredients: Ingredient[];
  amountMultiplier: number;
  unitSystem: UnitSystem;
  /** 1 when moving to a later step, -1 when moving to an earlier one. */
  direction: 1 | -1;
  canGoNext: boolean;
  canGoPrevious: boolean;
  onNext: () => void;
  onPrevious: () => void;
}

const variants = {
  enter: (direction: number) => ({ x: `${direction * 60}%`, opacity: 0 }),
  center: { x: 0, opacity: 1 },
  exit: (direction: number) => ({ x: `${direction * -60}%`, opacity: 0 }),
};

const reducedVariants = { enter: {}, center: {}, exit: {} };

/**
 * The current step. The whole area between the progress bar and the buttons
 * can be dragged sideways to change steps, and scrolls when the step is long.
 */
export const CookStep: FC<CookStepProps> = ({
  index,
  group,
  text,
  pictureUrl,
  ingredients,
  amountMultiplier,
  unitSystem,
  direction,
  canGoNext,
  canGoPrevious,
  onNext,
  onPrevious,
}) => {
  const { t } = useTranslation("recipe");
  const reduceMotion = useReducedMotion();

  return (
    <div className="relative min-h-0 flex-1 overflow-hidden">
      <AnimatePresence mode="popLayout" custom={direction} initial={false}>
        <motion.div
          key={index}
          custom={direction}
          variants={reduceMotion ? reducedVariants : variants}
          initial="enter"
          animate="center"
          exit="exit"
          transition={{ type: "spring", stiffness: 380, damping: 36 }}
          drag="x"
          dragConstraints={{ left: 0, right: 0 }}
          dragElastic={0.6}
          onDragEnd={(_, { offset, velocity }) => {
            const action = getSwipeAction({
              offset: offset.x,
              velocity: velocity.x,
              canGoNext,
              canGoPrevious,
            });
            if (action === "next") onNext();
            else if (action === "previous") onPrevious();
          }}
          className="h-full touch-pan-y overflow-y-auto"
        >
          <div className="flex min-h-full flex-col gap-3.5 pt-10 pb-6 md:gap-5 md:pt-16">
            <p className="section-label text-accent-ink">{group}</p>
            <h1 className="hero-title md:text-5xl">{text}</h1>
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
        </motion.div>
      </AnimatePresence>
    </div>
  );
};
