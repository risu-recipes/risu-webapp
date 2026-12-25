import { clearCookTimers } from "./cookTimers/timerStorage";
import { clearCookedToday } from "./recipeUtils/cookedToday";
import { clearRecipeBackups } from "./recipeUtils/recipeBackups";
import { clearStepProgress } from "./recipeUtils/storeStepProgression";
import { clearListCounts } from "./rememberedListCount";

/**
 * Forgets what an account left on this device, when it signs out or is deleted: the next one must not be offered its
 * drafts, step progress and timers, be told that it cooked something, or find what it searched for. How the app looks (view, language) stays.
 */
export function clearDeviceData() {
  clearRecipeBackups();
  clearStepProgress();
  clearCookTimers();
  clearCookedToday();
  clearListCounts();
}
