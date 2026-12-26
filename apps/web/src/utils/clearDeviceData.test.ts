import { beforeEach, describe, expect, it } from "vitest";
import { clearDeviceData, takeOverDevice } from "./clearDeviceData";
import { getCookTimers, setCookTimers } from "./cookTimers/timerStorage";
import { rememberLogged, wasLoggedToday } from "./recipeUtils/cookedToday";
import { defaultRecipeProgress, getRecipeStepProgress, setRecipeStepProgress } from "./recipeUtils/storeStepProgression";

const timer = { id: "t1", stepId: "s1", seconds: 60, totalSeconds: 60, runSeconds: 60, endsAt: 1, pausedLeft: null };
const progress = { current: 1, done: [0], amountMultiplier: 2 };

/** Cooks a recipe up to its second step, with a timer, and has a draft */
function cook() {
  setRecipeStepProgress("r1", progress);
  setCookTimers("r1", [timer]);
  rememberLogged("r1", "e1");
  localStorage.setItem("risu.recipeBackups:u1", "[]");
}

const left = () => ({ progress: getRecipeStepProgress("r1"), timers: getCookTimers("r1").length, cooked: wasLoggedToday("r1") });
const all = { progress, timers: 1, cooked: true };
const nothing = { progress: defaultRecipeProgress, timers: 0, cooked: false };

describe("takeOverDevice", () => {
  beforeEach(() => localStorage.clear());

  it("keeps everything for the same account", () => {
    takeOverDevice("u1");
    cook();
    takeOverDevice("u1");
    expect(left()).toEqual(all);
  });

  it("clears steps, timers and what was cooked for another account, but no drafts, which are kept by account", () => {
    takeOverDevice("u1");
    cook();
    takeOverDevice("u2");
    expect(left()).toEqual(nothing);
    expect(localStorage.getItem("risu.recipeBackups:u1")).toBe("[]");
  });

  it("keeps what a visitor did before they signed in", () => {
    cook();
    takeOverDevice("u1");
    expect(left()).toEqual(all);
  });

  it("starts over after signing out", () => {
    takeOverDevice("u1");
    clearDeviceData();
    expect(Object.keys(localStorage)).toEqual([]);
  });
});
