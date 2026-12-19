import type { FC } from "react";
import type { Recipe } from "../../models/recipe";
import { Button, buttonVariants, useOverlayState } from "@heroui/react";
import { stepPictureUrl } from "@risu/shared/image";
import { ChevronLeft, ChevronRight, ListX } from "lucide-react";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useNavigate, useParams } from "react-router";
import { ErrorState } from "../../components/errorState/errorState";
import { PageLoading } from "../../components/loading/pageLoading";
import { NotFound } from "../../components/notFound/notFound";
import { PageState } from "../../components/pageState/pageState";
import { PrivateRecipe } from "../../components/privateRecipe/privateRecipe";
import { useAuth } from "../../contexts/authContext";
import { RecipePageContext } from "../../contexts/recipePageContext";
import { useCooked } from "../../hooks/useCooked";
import { useRecipe } from "../../hooks/useRecipe";
import { useStepProgress } from "../../hooks/useStepProgress";
import { useToastAction } from "../../hooks/useToastAction";
import { useUnitSystem } from "../../hooks/useUnitSystem";
import { useWakeLock } from "../../hooks/useWakeLock";
import { cookedStats } from "../../utils/recipeUtils/cooked";
import {
  clampStepIndex,
  flattenSteps,
  getGroupStarts,
  getStepIngredients,
  isCookingFinished,
  isSegmentFilled,
} from "../../utils/recipeUtils/stepUtils";
import { CookDone } from "./cookDone/cookDone";
import { CookDoneActions } from "./cookDoneActions/cookDoneActions";
import { CookHeader } from "./cookHeader/cookHeader";
import { CookIngredients } from "./cookIngredients/cookIngredients";
import { CookProgress } from "./cookProgress/cookProgress";
import { CookStep } from "./cookStep/cookStep";
import { CookSwipe } from "./cookSwipe/cookSwipe";
import { useCookKeys } from "./useCookKeys";

export const Cook: FC = () => {
  const { id = "" } = useParams();
  const { recipe, isLoading, error, retry } = useRecipe(id);

  if (isLoading) {
    return <PageLoading />;
  }

  if (error === "not-found") {
    return <NotFound />;
  }

  if (error === "private") {
    return <PrivateRecipe />;
  }

  if (error || !recipe) {
    return <ErrorState onRetry={retry} />;
  }

  return <CookSession recipe={recipe} />;
};

const CookSession: FC<{ recipe: Recipe }> = ({ recipe }) => {
  const { t } = useTranslation("recipe");
  const { id } = recipe;
  const navigate = useNavigate();
  const { user } = useAuth();
  const unitSystem = useUnitSystem();
  const progress = useStepProgress(id);
  const { events, cookedNow } = useCooked(id, !!user);
  const toastAction = useToastAction();
  const [keepScreenOn, setKeepScreenOn] = useState(true);
  const wakeLock = useWakeLock(keepScreenOn);
  const [direction, setDirection] = useState<1 | -1>(1);
  /** The screen after the last step. */
  const [isDone, setIsDone] = useState(false);
  const ingredientsSheet = useOverlayState();
  const hasIngredients = recipe.ingredientCategories.some((category) => category.ingredients.length > 0);

  const steps = flattenSteps(recipe);
  const groupStarts = getGroupStarts(recipe.stepCategories);
  const current = clampStepIndex(progress.current, steps.length);
  const isLast = current === steps.length - 1;
  const recipePath = `/recipe/${id}?tab=steps`;

  // Opening cook mode again after the last step starts over, instead of on the finished last step
  useEffect(() => {
    if (isCookingFinished(progress.done, steps.length)) progress.reset();
    // Only when cook mode opens
    // eslint-disable-next-line react/exhaustive-deps
  }, []);

  const handleClose = () => navigate(recipePath, { replace: true });
  const handleNext = () => {
    if (steps.length === 0 || isDone) return;
    setDirection(1);
    progress.complete(current, steps.length);
    if (isLast) setIsDone(true);
  };
  const handlePrevious = () => {
    if (steps.length === 0) return;
    if (isDone) {
      setDirection(-1);
      setIsDone(false);
      progress.undo(current);
      return;
    }
    if (current === 0) return;
    setDirection(-1);
    progress.back(current);
  };
  const handleCooked = async () => {
    const isLogged = await toastAction.run(cookedNow, { failure: t("cooked.failed") });
    if (isLogged) handleClose();
  };

  useCookKeys({
    onNext: handleNext,
    onPrevious: handlePrevious,
    onClose: handleClose,
    isPaused: ingredientsSheet.isOpen,
  });

  if (steps.length === 0) {
    return (
      <PageState
        icon={ListX}
        title={t("cook.noSteps")}
        actions={(
          <Link
            to={`/recipe/${id}`}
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
  const stats = cookedStats(events);

  return (
    <div className="bg-cook-background fixed inset-0 z-40 overflow-hidden">
      <div className="mx-auto flex h-dvh max-w-3xl flex-col px-5 pt-3 pb-7 md:px-8 md:pt-6 md:pb-10">
        <CookHeader
          current={current + 1}
          total={steps.length}
          canKeepScreenOn={wakeLock.isSupported}
          keepScreenOn={keepScreenOn}
          onKeepScreenOnChange={setKeepScreenOn}
          onIngredients={hasIngredients ? ingredientsSheet.open : undefined}
          onClose={handleClose}
        />
        <CookProgress
          stepCount={steps.length}
          groupStarts={groupStarts}
          isFilled={(index) => isDone || isSegmentFilled(index, { current, done: progress.done })}
        />

        <CookSwipe
          position={isDone ? steps.length : current}
          direction={direction}
          canGoNext={!isDone}
          canGoPrevious={isDone || current > 0}
          onNext={handleNext}
          onPrevious={handlePrevious}
        >
          {isDone
            ? (
                <CookDone
                  lastStepText={step.text}
                  cookedCount={stats.count}
                  lastCookedAt={stats.lastCookedAt}
                  canLogCooked={!!user}
                />
              )
            : (
                <CookStep
                  group={group}
                  text={step.text}
                  pictureUrl={stepPictureUrl(recipe, step.id)}
                  ingredients={getStepIngredients(step, recipe)}
                  amountMultiplier={progress.amountMultiplier}
                  unitSystem={unitSystem}
                />
              )}
        </CookSwipe>

        {isDone
          ? (
              <CookDoneActions
                canLogCooked={!!user}
                isPending={toastAction.isPending}
                onPrevious={handlePrevious}
                onCooked={() => void handleCooked()}
                onClose={handleClose}
              />
            )
          : (
              <>
                <p className="text-muted mb-3 text-center text-xs">
                  {t("cook.swipeHint")}
                </p>
                <div className="flex gap-2.5">
                  <Button
                    isIconOnly
                    size="lg"
                    variant="outline"
                    aria-label={t("cook.previous")}
                    isDisabled={current === 0}
                    onPress={handlePrevious}
                  >
                    <ChevronLeft />
                  </Button>
                  <Button size="lg" variant="primary" fullWidth onPress={handleNext}>
                    {isLast ? t("cook.finish") : t("cook.next")}
                    <ChevronRight />
                  </Button>
                </div>
              </>
            )}
      </div>
      <RecipePageContext value={{ recipe, progress }}>
        <CookIngredients recipe={recipe} isOpen={ingredientsSheet.isOpen} onOpenChange={ingredientsSheet.setOpen} />
      </RecipePageContext>
    </div>
  );
};
