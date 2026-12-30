import { clearChat } from "./aiChat/chatStore";
import { clearCookTimers } from "./cookTimers/timerStorage";
import { readText, removeStored, writeText } from "./deviceStorage";
import { clearCookedToday } from "./recipeUtils/cookedToday";
import { clearRecipeBackups } from "./recipeUtils/recipeBackups";
import { clearStepProgress } from "./recipeUtils/storeStepProgression";
import { clearListCounts } from "./rememberedListCount";
import { rememberedPlanMonth } from "./rememberedPlanMonth";

/** The id of the account that was signed in here last, also after its session ended */
const accountKey = "risu.account";

function clearSharedStores() {
  clearStepProgress();
  clearCookTimers();
  clearCookedToday();
  clearListCounts();
  rememberedPlanMonth.clear();
  clearChat();
}

/** The next account on this device must not see these drafts, timers or searches. View and language stay. */
export function clearDeviceData() {
  clearRecipeBackups();
  clearSharedStores();
  removeStored(accountKey);
}

/**
 * For a session that ended without signing out: the same account keeps its steps and timers, another one starts
 * without them. Drafts are stored per account and stay.
 */
export function takeOverDevice(userId: string) {
  const last = readText(accountKey);
  if (last === userId) return;
  if (last !== null) clearSharedStores();
  writeText(accountKey, userId);
}
