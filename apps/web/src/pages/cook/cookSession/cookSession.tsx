import type { FC } from "react";
import type { CookOptions } from "./useCookSession";
import type { Recipe } from "@/models/recipe";
import { buttonVariants } from "@heroui/react";
import { stepPictureUrl } from "@risu/shared/image";
import { ListX } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { PageState } from "@/components/states/pageState/pageState";
import { RecipePageContext } from "@/contexts/recipePageContext";
import { useUnitSystem } from "@/hooks/useUnitSystem";
import { getStepIngredients, isSegmentFilled } from "@/utils/recipeUtils/stepUtils";
import { CookControls } from "../cookControls/cookControls";
import { CookDone } from "../cookDone/cookDone";
import { CookedTimes } from "../cookDone/cookedTimes";
import { SaveCookedCopy } from "../cookDone/saveCookedCopy";
import { CookDoneActions } from "../cookDoneActions/cookDoneActions";
import { CookHeader } from "../cookHeader/cookHeader";
import { CookIngredients } from "../cookIngredients/cookIngredients";
import { CookMenu } from "../cookMenu/cookMenu";
import { CookProgress } from "../cookProgress/cookProgress";
import { CookStep } from "../cookStep/cookStep";
import { CookSwipe } from "../cookSwipe/cookSwipe";
import { StepTimers } from "../cookTimers/stepTimers";
import { TimerDock } from "../cookTimers/timerDock";
import { CookLeaveDialog } from "./cookLeaveDialog";
import { StepAnnouncement } from "./stepAnnouncement";
import { useCookSession } from "./useCookSession";

export const CookSession: FC<{ recipe: Recipe; options?: CookOptions }> = ({ recipe, options }) => {
  const { t } = useTranslation("recipe");
  const unitSystem = useUnitSystem();
  const session = useCookSession(recipe, options);
  const { steps, current, isDone, progress, timers } = session;
  const hasIngredients = recipe.ingredientCategories.some((category) => category.ingredients.length > 0);

  if (steps.length === 0) {
    return (
      <PageState
        icon={ListX}
        title={t("cook.noSteps")}
        actions={(
          <Link
            to={options?.closeTo ?? `/recipe/${recipe.id}`}
            replace
            className={buttonVariants({ variant: "primary" })}
          >
            {t("cook.backToRecipe")}
          </Link>
        )}
      >
        {t("cook.noStepsDescription")}
      </PageState>
    );
  }

  const { group, step } = steps[current];
  const hasMenu = !isDone || hasIngredients || session.canKeepScreenOn;

  return (
    <div className="bg-cook-background fixed inset-0 z-40 overflow-hidden">
      {/* The page's name for the browser tab and screen readers; the steps show no recipe title */}
      <h1 className="sr-only">{recipe.title}</h1>
      <StepAnnouncement text={isDone ? t("cook.doneTitle") : t("cook.stepAnnouncement", { current: current + 1, total: steps.length, text: step.text })} />
      <div className="mx-auto flex h-dvh max-w-3xl flex-col px-5 pt-3 pb-7 md:px-8 md:pt-6 md:pb-10">
        <CookHeader
          current={current + 1}
          total={steps.length}
          onMenu={hasMenu ? session.menu.open : undefined}
          onClose={session.handleClose}
        />
        <CookProgress
          stepCount={steps.length}
          groupStarts={session.groupStarts}
          isFilled={(index) => isDone || isSegmentFilled(index, { current, done: progress.done })}
          hasTimer={session.hasTimer}
        />

        <CookSwipe
          position={isDone ? steps.length : current}
          direction={session.direction}
          canGoNext={!isDone}
          canGoPrevious={isDone || current > 0}
          onNext={session.handleNext}
          onPrevious={session.handlePrevious}
        >
          {isDone
            ? (
                <CookDone>
                  {options?.elsewhere
                    ? <SaveCookedCopy copy={options.elsewhere.copy} />
                    : session.canLogCooked && <CookedTimes {...session.stats} />}
                </CookDone>
              )
            : (
                <CookStep
                  group={group}
                  text={step.text}
                  offers={session.currentOffers}
                  timers={<StepTimers stepId={step.id} offers={session.currentOffers} timers={timers} />}
                  pictureUrl={options?.stepPictureUrls ? (options.stepPictureUrls[step.id] ?? null) : stepPictureUrl(recipe, step.id)}
                  ingredients={getStepIngredients(step, recipe)}
                  amountMultiplier={progress.amountMultiplier}
                  unitSystem={unitSystem}
                />
              )}
        </CookSwipe>

        <TimerDock entries={session.dockTimers} timers={timers} onGoTo={session.handleGoTo} />
        {isDone
          ? (
              <CookDoneActions
                canLogCooked={session.canLogCooked}
                isPending={session.isCookedPending}
                onPrevious={session.handlePrevious}
                onCooked={session.handleCooked}
                onClose={session.handleClose}
              />
            )
          : (
              <CookControls
                isFirst={current === 0}
                isLast={session.isLast}
                onPrevious={session.handlePrevious}
                onNext={session.handleNext}
              />
            )}
      </div>
      <RecipePageContext value={{ recipe, progress }}>
        <CookIngredients recipe={recipe} isOpen={session.ingredientsSheet.isOpen} onOpenChange={session.ingredientsSheet.setOpen} />
      </RecipePageContext>
      <CookMenu
        isOpen={session.menu.isOpen}
        onOpenChange={session.menu.setOpen}
        onIngredients={hasIngredients ? session.ingredientsSheet.open : undefined}
        stepNumber={isDone ? null : current + 1}
        onStartTimer={session.startTimer}
        canKeepScreenOn={session.canKeepScreenOn}
        keepScreenOn={session.keepScreenOn}
        onKeepScreenOnChange={session.setKeepScreenOn}
      />
      <CookLeaveDialog isOpen={session.leave.isAsking} count={timers.activeCount} onStay={session.leave.stay} onLeave={session.leave.leave} />
    </div>
  );
};
