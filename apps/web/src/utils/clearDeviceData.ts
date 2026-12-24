import { clearCookTimers } from "./cookTimers/timerStorage";
import { clearCookedToday } from "./recipeUtils/cookedToday";
import { clearRecipeBackups } from "./recipeUtils/recipeBackups";
import { clearStepProgress } from "./recipeUtils/storeStepProgression";

/**
 * Forgets what an account left on this device, when it signs out or is deleted: the next one must not be offered its
 * drafts, step progress and timers, or be told that it cooked something. How the app looks (view, language) stays.
 */
export function clearDeviceData() {
  clearRecipeBackups();
  clearStepProgress();
  clearCookTimers();
  clearCookedToday();
}
