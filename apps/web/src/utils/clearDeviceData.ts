import { clearCookTimers } from "./cookTimers/timerStorage";
import { readText, removeStored, writeText } from "./deviceStorage";
import { clearCookedToday } from "./recipeUtils/cookedToday";
import { clearRecipeBackups } from "./recipeUtils/recipeBackups";
import { clearStepProgress } from "./recipeUtils/storeStepProgression";
import { clearListCounts } from "./rememberedListCount";
import { rememberedPlanMonth } from "./rememberedPlanMonth";

/** The id of the account that was signed in here last, also after its session ended */
const accountKey = "risu.account";

/** What is stored for whoever uses the device, not by account */
function clearSharedStores() {
  clearStepProgress();
  clearCookTimers();
  clearCookedToday();
  clearListCounts();
  rememberedPlanMonth.clear();
}

/**
 * Forgets what an account left on this device, when it signs out or is deleted: the next one must not be offered its
 * drafts, step progress and timers, be told that it cooked something, or find what it searched for. How the app looks (view, language) stays.
 */
export function clearDeviceData() {
  clearRecipeBackups();
  clearSharedStores();
  removeStored(accountKey);
}

/**
 * For a session that ended without signing out (it expired, or was ended elsewhere): the same account finds its steps
 * and timers again, another one starts without them. Drafts are kept by account, so they wait for theirs.
 */
export function takeOverDevice(userId: string) {
  const last = readText(accountKey);
  if (last === userId) return;
  if (last !== null) clearSharedStores();
  writeText(accountKey, userId);
}
