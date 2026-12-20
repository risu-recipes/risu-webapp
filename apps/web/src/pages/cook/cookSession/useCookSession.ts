import type { Recipe } from "../../../models/recipe";
import { useOverlayState } from "@heroui/react";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router";
import { useAuth } from "../../../contexts/authContext";
import { useCooked } from "../../../hooks/useCooked";
import { useStepProgress } from "../../../hooks/useStepProgress";
import { useToastAction } from "../../../hooks/useToastAction";
import { useWakeLock } from "../../../hooks/useWakeLock";
import { cookedStats } from "../../../utils/recipeUtils/cooked";
import { clampStepIndex, flattenSteps, getGroupStarts, isCookingFinished } from "../../../utils/recipeUtils/stepUtils";
import { useCookKeys } from "../useCookKeys";

/** What differs when cook mode is not opened for a recipe read by its id (a shared one). */
export interface CookOptions {
  /** Where closing goes; the recipe page when left out. */
  closeTo?: string;
  /** The key of the step progress; the recipe id when left out. */
  progressKey?: string;
  /** Ready picture URLs by step id, instead of the recipe's own picture routes. */
  stepPictureUrls?: Record<string, string>;
  /** Logging "cooked it" needs a recipe of the viewer's reach; false for a shared one even when signed in. */
  canLogCooked?: boolean;
}

/** The state of one cook mode run: which step, going next / back, finishing and logging "cooked it" */
export function useCookSession(recipe: Recipe, options: CookOptions = {}) {
  const { t } = useTranslation("recipe");
  const { id } = recipe;
  const navigate = useNavigate();
  const { user } = useAuth();
  const progress = useStepProgress(options.progressKey ?? id);
  const canLogCooked = !!user && (options.canLogCooked ?? true);
  const { events, cookedNow } = useCooked(id, canLogCooked);
  const toastAction = useToastAction();
  const [keepScreenOn, setKeepScreenOn] = useState(true);
  const wakeLock = useWakeLock(keepScreenOn);
  const [direction, setDirection] = useState<1 | -1>(1);
  /** The screen after the last step. */
  const [isDone, setIsDone] = useState(false);
  const ingredientsSheet = useOverlayState();

  const steps = flattenSteps(recipe);
  const current = clampStepIndex(progress.current, steps.length);
  const isLast = current === steps.length - 1;

  // Opening cook mode again after the last step starts over, instead of on the finished last step
  useEffect(() => {
    if (isCookingFinished(progress.done, steps.length)) progress.reset();
    // Only when cook mode opens
    // eslint-disable-next-line react/exhaustive-deps
  }, []);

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
  const handleCooked = async () => {
    const isLogged = await toastAction.run(cookedNow, { failure: t("cooked.failed") });
    if (isLogged) handleClose();
  };

  useCookKeys({ onNext: handleNext, onPrevious: handlePrevious, onClose: handleClose, isPaused: ingredientsSheet.isOpen });

  return {
    canLogCooked,
    canKeepScreenOn: wakeLock.isSupported,
    keepScreenOn,
    setKeepScreenOn,
    ingredientsSheet,
    steps,
    groupStarts: getGroupStarts(recipe.stepCategories),
    current,
    isLast,
    isDone,
    direction,
    progress,
    stats: cookedStats(events),
    isCookedPending: toastAction.isPending,
    handleClose,
    handleNext,
    handlePrevious,
    handleCooked,
  };
}
