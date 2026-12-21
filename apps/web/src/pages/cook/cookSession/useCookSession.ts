import type { Recipe } from "../../../models/recipe";
import type { DockTimer } from "../cookTimers/timerDock";
import { useOverlayState } from "@heroui/react";
import { stepTimers } from "@risu/shared/stepTimer";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router";
import { useAuth } from "../../../contexts/authContext";
import { useCooked } from "../../../hooks/useCooked";
import { useStepProgress } from "../../../hooks/useStepProgress";
import { useToastAction } from "../../../hooks/useToastAction";
import { useWakeLock } from "../../../hooks/useWakeLock";
import { hasRunningTimers } from "../../../utils/cookTimers/cookTimer";
import { getCookTimers } from "../../../utils/cookTimers/timerStorage";
import { cookedStats } from "../../../utils/recipeUtils/cooked";
import { clampStepIndex, flattenSteps, getGroupStarts, isCookingFinished } from "../../../utils/recipeUtils/stepUtils";
import { useCookTimers } from "../cookTimers/useCookTimers";
import { useCookKeys } from "../useCookKeys";
import { useCookLeave } from "./useCookLeave";

/** What differs when cook mode is not opened for a recipe read by its id (a shared one). */
export interface CookOptions {
  /** Where closing goes; the recipe page when left out. */
  closeTo?: string;
  /** The key of the step progress (and the timers); the recipe id when left out. */
  progressKey?: string;
  /** Ready picture URLs by step id, instead of the recipe's own picture routes. */
  stepPictureUrls?: Record<string, string>;
  /** Logging "cooked it" needs a recipe of the viewer's reach; false for a shared one even when signed in. */
  canLogCooked?: boolean;
}

/** The state of one cook mode run: which step, going next / back, timers, finishing and logging "cooked it" */
export function useCookSession(recipe: Recipe, options: CookOptions = {}) {
  const { t } = useTranslation("recipe");
  const { id } = recipe;
  const navigate = useNavigate();
  const { user } = useAuth();
  const progressKey = options.progressKey ?? id;
  const progress = useStepProgress(progressKey);
  const canLogCooked = !!user && (options.canLogCooked ?? true);
  const { events, cookedNow } = useCooked(id, canLogCooked);
  const toastAction = useToastAction();
  const [keepScreenOn, setKeepScreenOn] = useState(true);
  const wakeLock = useWakeLock(keepScreenOn);
  const [direction, setDirection] = useState<1 | -1>(1);
  const ingredientsSheet = useOverlayState();
  const menu = useOverlayState();

  const steps = flattenSteps(recipe);
  const current = clampStepIndex(progress.current, steps.length);
  const isLast = current === steps.length - 1;
  // Opening cook mode again after the last step starts over, instead of on the finished last step. While a timer of
  // that session still runs (a reload on the finished screen) it opens on the finished screen instead, timers kept.
  const [opening] = useState(() => {
    const isFinished = isCookingFinished(progress.done, steps.length);
    const keepsTimers = isFinished && hasRunningTimers(getCookTimers(progressKey), Date.now());
    return { startsOver: isFinished && !keepsTimers, isDone: keepsTimers };
  });
  const { startsOver } = opening;
  /** The screen after the last step. */
  const [isDone, setIsDone] = useState(opening.isDone);
  const timers = useCookTimers(progressKey, { startsOver, stepIds: steps.map(({ step }) => step.id) });
  const leave = useCookLeave(timers.activeCount, timers.clear);

  useEffect(() => {
    if (startsOver) progress.reset();
    // Only when cook mode opens
    // eslint-disable-next-line react/exhaustive-deps
  }, []);

  const stepIndexOf = new Map(steps.map(({ step }, index) => [step.id, index]));
  const dockTimers: DockTimer[] = timers.timers.flatMap((timer) => {
    const stepIndex = stepIndexOf.get(timer.stepId);
    // The step shown has its timers in the step itself
    return stepIndex === undefined || (stepIndex === current && !isDone) ? [] : [{ timer, stepIndex, group: steps[stepIndex].group }];
  });
  const timerSteps = new Set(timers.timers.map((timer) => stepIndexOf.get(timer.stepId)));

  const handleClose = () => navigate(options.closeTo ?? `/recipe/${id}?tab=steps`, { replace: true });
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
  const handleGoTo = (index: number) => {
    if (index === current && !isDone) return;
    setDirection(isDone || index < current ? -1 : 1);
    setIsDone(false);
    // From the finished screen the last step is not done any more, as with Previous
    progress.goTo(index, isDone ? current : undefined);
  };
  const handleCooked = async () => {
    const isLogged = await toastAction.run(cookedNow, { failure: t("cooked.failed") });
    if (!isLogged) return;
    // The timers stop only once it is logged: when logging fails, the person stays with their timers
    leave.release();
    handleClose();
  };

  useCookKeys({
    onNext: handleNext,
    onPrevious: handlePrevious,
    onClose: handleClose,
    isPaused: ingredientsSheet.isOpen || menu.isOpen || leave.isAsking,
  });

  return {
    canLogCooked,
    canKeepScreenOn: wakeLock.isSupported,
    keepScreenOn,
    setKeepScreenOn,
    ingredientsSheet,
    menu,
    steps,
    groupStarts: getGroupStarts(recipe.stepCategories),
    current,
    isLast,
    isDone,
    direction,
    progress,
    stats: cookedStats(events),
    isCookedPending: toastAction.isPending,
    timers,
    leave,
    dockTimers,
    hasTimer: (index: number) => timerSteps.has(index),
    /** The timers the step shown offers */
    currentOffers: steps.length > 0 ? stepTimers(steps[current].step, recipe.language) : [],
    startTimer: (seconds: number) => {
      if (steps.length > 0) timers.start(steps[current].step.id, seconds);
    },
    handleClose,
    handleNext,
    handlePrevious,
    handleGoTo,
    handleCooked: () => leave.guard(() => void handleCooked()),
  };
}
